import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import {
  IDataNormalizer,
  CanonicalOrder,
  CanonicalOrderItem,
  NormalizationResult,
  NormalizationError,
  SchemaInfo,
  Address,
} from '../../interfaces/normalizer.interface';
import { WooCommerceOrderPayload, WooCommerceOrderStatus, WooCommerceAddress } from './woocommerce.types';

/**
 * WooCommerce Data Normalizer
 * Transforms WooCommerce order schema into canonical order model
 */
@Injectable()
export class WooCommerceNormalizer implements IDataNormalizer<WooCommerceOrderPayload, CanonicalOrder> {
  readonly providerCode = 'woocommerce';

  private readonly expectedFields = [
    'id',
    'number',
    'status',
    'currency',
    'total',
    'billing',
    'shipping',
    'line_items',
    'date_created',
  ];

  normalize(raw: WooCommerceOrderPayload): NormalizationResult<CanonicalOrder> {
    const errors: NormalizationError[] = [];
    const warnings: string[] = [];

    try {
      // Validate first
      const validation = this.validate(raw);
      if (!validation.valid) {
        return {
          success: false,
          errors: validation.errors.map((msg) => ({
            field: 'validation',
            message: msg,
          })),
        };
      }

      // Map status
      const status = this.mapOrderStatus(raw.status);

      // Parse amounts
      const subtotal = this.parseAmount(raw.subtotal, 'subtotal', errors);
      const taxAmount = this.parseAmount(raw.total_tax, 'tax', errors);
      const shippingAmount = this.parseAmount(raw.shipping_total, 'shipping', errors);
      const discountAmount = this.parseAmount(raw.discount_total, 'discount', errors);
      const totalAmount = this.parseAmount(raw.total, 'total', errors);

      // Map addresses
      const shippingAddress = this.mapAddress(raw.shipping);
      const billingAddress = this.mapAddress(raw.billing);

      // Map line items
      const items = this.mapLineItems(raw.line_items, errors);

      // Customer info from billing
      const customerName = [raw.billing.first_name, raw.billing.last_name]
        .filter(Boolean)
        .join(' ') || undefined;

      // Parse timestamps
      const orderedAt = new Date(raw.date_created);
      const paidAt = raw.date_paid ? new Date(raw.date_paid) : undefined;
      const deliveredAt = raw.date_completed ? new Date(raw.date_completed) : undefined;

      // Amount verification
      const calculatedTotal = subtotal + taxAmount + shippingAmount - discountAmount;
      if (Math.abs(totalAmount - calculatedTotal) > 0.01) {
        warnings.push(`Total amount (${totalAmount}) differs from calculated (${calculatedTotal})`);
      }

      const canonical: CanonicalOrder = {
        externalId: raw.id.toString(),
        externalNumber: raw.number,
        status,
        currency: raw.currency || 'USD',
        subtotal,
        taxAmount,
        shippingAmount,
        discountAmount,
        totalAmount,
        customerEmail: raw.billing.email || undefined,
        customerName,
        customerPhone: raw.billing.phone || undefined,
        shippingAddress,
        billingAddress,
        orderedAt,
        paidAt,
        deliveredAt,
        items,
      };

      return {
        success: errors.length === 0,
        data: canonical,
        errors: errors.length > 0 ? errors : undefined,
        warnings: warnings.length > 0 ? warnings : undefined,
      };
    } catch (error) {
      return {
        success: false,
        errors: [
          {
            field: 'unknown',
            message: `Unexpected normalization error: ${error.message}`,
          },
        ],
      };
    }
  }

  validate(raw: WooCommerceOrderPayload): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!raw.id) {
      errors.push('Missing required field: id');
    }

    if (!raw.date_created) {
      errors.push('Missing required field: date_created');
    }

    if (!raw.line_items || !Array.isArray(raw.line_items)) {
      errors.push('Missing or invalid field: line_items');
    }

    if (raw.line_items && raw.line_items.length === 0) {
      errors.push('Order has no line items');
    }

    if (!raw.total) {
      errors.push('Missing required field: total');
    }

    if (!raw.billing) {
      errors.push('Missing required field: billing');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  extractSchemaInfo(raw: WooCommerceOrderPayload): SchemaInfo {
    const fields = Object.keys(raw).sort();
    const hash = crypto
      .createHash('md5')
      .update(fields.join(','))
      .digest('hex');

    return {
      version: 'wc/v3', // WooCommerce API version
      fields,
      hash,
    };
  }

  detectSchemaDrift(current: SchemaInfo, expected: SchemaInfo): boolean {
    const missingFields = this.expectedFields.filter(
      (field) => !current.fields.includes(field),
    );

    return missingFields.length > 0;
  }

  /**
   * Map WooCommerce status to canonical status
   */
  private mapOrderStatus(status: WooCommerceOrderStatus): CanonicalOrder['status'] {
    const statusMap: Record<WooCommerceOrderStatus, CanonicalOrder['status']> = {
      pending: 'PENDING',
      processing: 'PROCESSING',
      'on-hold': 'PENDING',
      completed: 'DELIVERED',
      cancelled: 'CANCELLED',
      refunded: 'REFUNDED',
      failed: 'CANCELLED',
      trash: 'CANCELLED',
    };

    return statusMap[status] || 'PENDING';
  }

  /**
   * Parse amount string to number
   */
  private parseAmount(
    value: string | undefined,
    fieldName: string,
    errors: NormalizationError[],
  ): number {
    if (!value) return 0;

    const parsed = parseFloat(value);
    if (isNaN(parsed)) {
      errors.push({
        field: fieldName,
        message: `Invalid amount format`,
        value,
      });
      return 0;
    }

    return parsed;
  }

  /**
   * Map WooCommerce address to canonical address
   */
  private mapAddress(wcAddr: WooCommerceAddress): Address | undefined {
    if (!wcAddr.address_1 || !wcAddr.city || !wcAddr.country) {
      return undefined;
    }

    return {
      line1: wcAddr.address_1,
      line2: wcAddr.address_2 || undefined,
      city: wcAddr.city,
      state: wcAddr.state || undefined,
      postalCode: wcAddr.postcode || '',
      country: wcAddr.country,
    };
  }

  /**
   * Map line items to canonical format
   */
  private mapLineItems(
    items: WooCommerceOrderPayload['line_items'],
    errors: NormalizationError[],
  ): CanonicalOrderItem[] {
    return items.map((item, index) => {
      const unitPrice = item.price;
      const totalPrice = parseFloat(item.total);

      if (isNaN(unitPrice)) {
        errors.push({
          field: `line_items[${index}].price`,
          message: 'Invalid price format',
          value: item.price,
        });
      }

      // Extract metadata as attributes
      const attributes: Record<string, any> = {
        productId: item.product_id,
        variationId: item.variation_id,
      };

      if (item.meta_data && item.meta_data.length > 0) {
        item.meta_data.forEach((meta) => {
          attributes[meta.key] = meta.value;
        });
      }

      return {
        externalId: item.id.toString(),
        sku: item.sku || undefined,
        name: item.name,
        quantity: item.quantity,
        unitPrice: isNaN(unitPrice) ? 0 : unitPrice,
        totalPrice: isNaN(totalPrice) ? 0 : totalPrice,
        attributes,
      };
    });
  }
}
