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
import { ShopifyOrderPayload, ShopifyAddress } from './shopify.types';

/**
 * Shopify Data Normalizer
 * Transforms Shopify order schema into canonical order model
 */
@Injectable()
export class ShopifyNormalizer implements IDataNormalizer<ShopifyOrderPayload, CanonicalOrder> {
  readonly providerCode = 'shopify';

  // Expected fields for schema drift detection
  private readonly expectedFields = [
    'id',
    'order_number',
    'financial_status',
    'fulfillment_status',
    'currency',
    'total_price',
    'email',
    'line_items',
    'created_at',
  ];

  normalize(raw: ShopifyOrderPayload): NormalizationResult<CanonicalOrder> {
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
      const status = this.mapOrderStatus(raw.financial_status, raw.fulfillment_status);

      // Parse amounts
      const subtotal = this.parseAmount(raw.subtotal_price, 'subtotal', errors);
      const taxAmount = this.parseAmount(raw.total_tax, 'tax', errors);
      const shippingAmount = this.parseAmount(
        raw.total_shipping_price_set?.shop_money?.amount || '0',
        'shipping',
        errors,
      );
      const discountAmount = this.parseAmount(raw.total_discounts, 'discount', errors);
      const totalAmount = this.parseAmount(raw.total_price, 'total', errors);

      // Map addresses
      const shippingAddress = raw.shipping_address
        ? this.mapAddress(raw.shipping_address)
        : undefined;
      const billingAddress = raw.billing_address
        ? this.mapAddress(raw.billing_address)
        : undefined;

      // Map line items
      const items = this.mapLineItems(raw.line_items, errors);

      // Customer name
      const customerName = this.extractCustomerName(raw);

      // Parse timestamps
      const orderedAt = new Date(raw.created_at);
      const paidAt = raw.financial_status === 'paid' ? new Date(raw.processed_at) : undefined;
      const cancelledAt = raw.cancelled_at ? new Date(raw.cancelled_at) : undefined;

      // Check for potential issues
      if (totalAmount !== subtotal + taxAmount + shippingAmount - discountAmount) {
        warnings.push('Total amount does not match sum of components');
      }

      const canonical: CanonicalOrder = {
        externalId: raw.id.toString(),
        externalNumber: raw.name,
        status,
        currency: raw.currency || 'USD',
        subtotal,
        taxAmount,
        shippingAmount,
        discountAmount,
        totalAmount,
        customerEmail: raw.email || undefined,
        customerName,
        customerPhone: raw.phone || raw.customer?.phone || undefined,
        shippingAddress,
        billingAddress,
        orderedAt,
        paidAt,
        cancelledAt,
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

  validate(raw: ShopifyOrderPayload): { valid: boolean; errors: string[] } {
    const errors: string[] = [];

    if (!raw.id) {
      errors.push('Missing required field: id');
    }

    if (!raw.created_at) {
      errors.push('Missing required field: created_at');
    }

    if (!raw.line_items || !Array.isArray(raw.line_items)) {
      errors.push('Missing or invalid field: line_items');
    }

    if (raw.line_items && raw.line_items.length === 0) {
      errors.push('Order has no line items');
    }

    if (!raw.total_price) {
      errors.push('Missing required field: total_price');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  extractSchemaInfo(raw: ShopifyOrderPayload): SchemaInfo {
    const fields = Object.keys(raw).sort();
    const hash = crypto
      .createHash('md5')
      .update(fields.join(','))
      .digest('hex');

    return {
      version: '2024-01', // Shopify API version
      fields,
      hash,
    };
  }

  detectSchemaDrift(current: SchemaInfo, expected: SchemaInfo): boolean {
    // Check if any expected fields are missing
    const missingFields = this.expectedFields.filter(
      (field) => !current.fields.includes(field),
    );

    if (missingFields.length > 0) {
      return true;
    }

    // Allow new fields (non-breaking change) but flag significant hash changes
    return current.hash !== expected.hash && missingFields.length > 0;
  }

  /**
   * Map Shopify financial/fulfillment status to canonical status
   */
  private mapOrderStatus(
    financialStatus: string,
    fulfillmentStatus: string | null,
  ): CanonicalOrder['status'] {
    // Handle financial status first
    if (financialStatus === 'refunded') return 'REFUNDED';
    if (financialStatus === 'voided') return 'CANCELLED';

    // Then fulfillment status
    if (fulfillmentStatus === 'fulfilled') return 'DELIVERED';
    if (fulfillmentStatus === 'partial') return 'SHIPPED';

    // Fall back to financial status
    if (financialStatus === 'paid') return 'PROCESSING';
    if (financialStatus === 'pending' || financialStatus === 'authorized') return 'PENDING';

    return 'PENDING';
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
   * Map Shopify address to canonical address
   */
  private mapAddress(shopifyAddr: ShopifyAddress): Address | undefined {
    if (!shopifyAddr.address1 || !shopifyAddr.city || !shopifyAddr.country) {
      return undefined;
    }

    return {
      line1: shopifyAddr.address1,
      line2: shopifyAddr.address2 || undefined,
      city: shopifyAddr.city,
      state: shopifyAddr.province || shopifyAddr.province_code || undefined,
      postalCode: shopifyAddr.zip || '',
      country: shopifyAddr.country_code || shopifyAddr.country,
    };
  }

  /**
   * Map line items to canonical format
   */
  private mapLineItems(
    items: ShopifyOrderPayload['line_items'],
    errors: NormalizationError[],
  ): CanonicalOrderItem[] {
    return items.map((item, index) => {
      const unitPrice = parseFloat(item.price);
      const discount = parseFloat(item.total_discount || '0');
      const totalPrice = unitPrice * item.quantity - discount;

      if (isNaN(unitPrice)) {
        errors.push({
          field: `line_items[${index}].price`,
          message: 'Invalid price format',
          value: item.price,
        });
      }

      return {
        externalId: item.id.toString(),
        sku: item.sku || undefined,
        name: item.title,
        quantity: item.quantity,
        unitPrice: isNaN(unitPrice) ? 0 : unitPrice,
        totalPrice: isNaN(totalPrice) ? 0 : totalPrice,
        attributes: {
          variantId: item.variant_id,
          variantTitle: item.variant_title,
          properties: item.properties,
        },
      };
    });
  }

  /**
   * Extract customer full name
   */
  private extractCustomerName(raw: ShopifyOrderPayload): string | undefined {
    const customer = raw.customer;
    if (customer?.first_name || customer?.last_name) {
      return [customer.first_name, customer.last_name].filter(Boolean).join(' ');
    }

    const shipping = raw.shipping_address;
    if (shipping?.first_name || shipping?.last_name) {
      return [shipping.first_name, shipping.last_name].filter(Boolean).join(' ');
    }

    return undefined;
  }
}
