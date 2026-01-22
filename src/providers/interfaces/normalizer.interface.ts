import { Order, OrderItem } from '@prisma/client';

/**
 * Canonical order model (what we normalize to)
 */
export interface CanonicalOrder {
  externalId: string;
  externalNumber?: string;
  status: 'PENDING' | 'CONFIRMED' | 'PROCESSING' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED' | 'REFUNDED';
  currency: string;
  subtotal: number;
  taxAmount: number;
  shippingAmount: number;
  discountAmount: number;
  totalAmount: number;
  customerEmail?: string;
  customerName?: string;
  customerPhone?: string;
  shippingAddress?: Address;
  billingAddress?: Address;
  orderedAt: Date;
  paidAt?: Date;
  shippedAt?: Date;
  deliveredAt?: Date;
  cancelledAt?: Date;
  items: CanonicalOrderItem[];
}

export interface CanonicalOrderItem {
  externalId?: string;
  sku?: string;
  name: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  attributes?: Record<string, any>;
}

export interface Address {
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postalCode: string;
  country: string;
}

/**
 * Result of normalization
 */
export interface NormalizationResult<T = CanonicalOrder> {
  success: boolean;
  data?: T;
  errors?: NormalizationError[];
  warnings?: string[];
}

export interface NormalizationError {
  field: string;
  message: string;
  value?: any;
}

/**
 * Schema version info for drift detection
 */
export interface SchemaInfo {
  version: string;
  fields: string[];
  hash: string;
}

/**
 * Interface for data normalizers
 * Each provider has its own normalizer that maps to canonical model
 */
export interface IDataNormalizer<TInput = any, TOutput = CanonicalOrder> {
  /**
   * Provider code this normalizer handles
   */
  readonly providerCode: string;

  /**
   * Normalize raw provider data to canonical model
   */
  normalize(raw: TInput): NormalizationResult<TOutput>;

  /**
   * Validate raw data before normalization
   */
  validate(raw: TInput): { valid: boolean; errors: string[] };

  /**
   * Extract schema info from payload (for drift detection)
   */
  extractSchemaInfo(raw: TInput): SchemaInfo;

  /**
   * Check if schema has drifted from expected
   */
  detectSchemaDrift(current: SchemaInfo, expected: SchemaInfo): boolean;
}
