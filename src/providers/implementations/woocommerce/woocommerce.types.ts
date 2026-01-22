/**
 * WooCommerce Order Schema (simplified version of actual WooCommerce API response)
 * @see https://woocommerce.github.io/woocommerce-rest-api-docs/#order-properties
 */
export interface WooCommerceOrderPayload {
  id: number;
  number: string;
  status: WooCommerceOrderStatus;
  currency: string;
  
  // Dates
  date_created: string;
  date_modified: string;
  date_completed: string | null;
  date_paid?: string | null;
  
  // Amounts
  total: string;
  subtotal: string;
  total_tax: string;
  shipping_total: string;
  discount_total: string;
  
  // Payment
  payment_method: string;
  payment_method_title: string;
  transaction_id: string;
  
  // Customer
  customer_id: number;
  customer_note?: string;
  
  // Addresses
  billing: WooCommerceAddress & {
    email: string;
    phone: string;
  };
  shipping: WooCommerceAddress;
  
  // Line items
  line_items: WooCommerceLineItem[];
  
  // Metadata
  meta_data: Array<{
    id: number;
    key: string;
    value: any;
  }>;
}

export type WooCommerceOrderStatus =
  | 'pending'
  | 'processing'
  | 'on-hold'
  | 'completed'
  | 'cancelled'
  | 'refunded'
  | 'failed'
  | 'trash';

export interface WooCommerceAddress {
  first_name: string;
  last_name: string;
  company: string;
  address_1: string;
  address_2: string;
  city: string;
  state: string;
  postcode: string;
  country: string;
}

export interface WooCommerceLineItem {
  id: number;
  name: string;
  product_id: number;
  variation_id: number;
  quantity: number;
  subtotal: string;
  total: string;
  sku: string;
  price: number;
  meta_data?: Array<{
    id: number;
    key: string;
    value: any;
    display_key?: string;
    display_value?: string;
  }>;
}

/**
 * Webhook event types
 */
export type WooCommerceWebhookEvent =
  | 'order.created'
  | 'order.updated'
  | 'order.deleted';
