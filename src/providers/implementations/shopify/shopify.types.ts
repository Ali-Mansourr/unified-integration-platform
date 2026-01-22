/**
 * Shopify Order Schema (simplified version of actual Shopify API response)
 * @see https://shopify.dev/docs/api/admin-rest/2024-01/resources/order
 */
export interface ShopifyOrderPayload {
  id: number;
  admin_graphql_api_id: string;
  order_number: number;
  name: string; // e.g., "#1001"
  
  // Financial status
  financial_status: 'pending' | 'authorized' | 'partially_paid' | 'paid' | 'partially_refunded' | 'refunded' | 'voided';
  fulfillment_status: 'unfulfilled' | 'partial' | 'fulfilled' | null;
  
  // Amounts
  currency: string;
  current_subtotal_price: string;
  current_total_price: string;
  current_total_tax: string;
  current_total_discounts: string;
  subtotal_price: string;
  total_price: string;
  total_tax: string;
  total_discounts: string;
  total_shipping_price_set: {
    shop_money: { amount: string; currency_code: string };
    presentment_money: { amount: string; currency_code: string };
  };
  
  // Customer info
  email: string | null;
  phone: string | null;
  customer: ShopifyCustomer | null;
  
  // Addresses
  billing_address: ShopifyAddress | null;
  shipping_address: ShopifyAddress | null;
  
  // Line items
  line_items: ShopifyLineItem[];
  
  // Timestamps
  created_at: string;
  updated_at: string;
  processed_at: string;
  closed_at: string | null;
  cancelled_at: string | null;
  
  // Additional metadata
  tags: string;
  note: string | null;
  source_name: string;
  gateway: string;
}

export interface ShopifyCustomer {
  id: number;
  email: string | null;
  first_name: string | null;
  last_name: string | null;
  phone: string | null;
  default_address: ShopifyAddress | null;
}

export interface ShopifyAddress {
  first_name: string | null;
  last_name: string | null;
  address1: string | null;
  address2: string | null;
  city: string | null;
  province: string | null;
  province_code: string | null;
  country: string | null;
  country_code: string | null;
  zip: string | null;
  phone: string | null;
}

export interface ShopifyLineItem {
  id: number;
  title: string;
  quantity: number;
  sku: string | null;
  variant_id: number | null;
  variant_title: string | null;
  price: string;
  total_discount: string;
  fulfillment_status: 'fulfilled' | 'partial' | null;
  properties: Array<{ name: string; value: string }>;
}
