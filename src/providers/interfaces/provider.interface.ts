import { ProviderType } from '@prisma/client';

/**
 * Raw data from external provider (before normalization)
 */
export interface RawProviderData<T = any> {
  externalId: string;
  payload: T;
  receivedAt: Date;
  metadata?: Record<string, any>;
}

/**
 * Result of fetching data from a provider
 */
export interface ProviderFetchResult<T = any> {
  success: boolean;
  data: RawProviderData<T>[];
  cursor?: string; // For pagination
  hasMore?: boolean;
  error?: {
    code: string;
    message: string;
    retryable: boolean;
  };
  metadata?: {
    responseTime: number;
    recordCount: number;
  };
}

/**
 * Provider health status
 */
export interface ProviderHealthStatus {
  isHealthy: boolean;
  latency?: number;
  lastCheck: Date;
  details?: Record<string, any>;
}

/**
 * Configuration for a provider
 */
export interface ProviderConfig {
  id: string;
  code: string;
  name: string;
  type: ProviderType;
  settings: Record<string, any>;
}

/**
 * Abstract base interface that all providers must implement
 * This enables the Strategy pattern - providers can be swapped without changing ingestion logic
 */
export interface IProvider {
  /**
   * Unique provider code (e.g., 'shopify', 'woocommerce')
   */
  readonly code: string;

  /**
   * Provider type (POLLING or WEBHOOK)
   */
  readonly type: ProviderType;

  /**
   * Initialize the provider with configuration
   */
  initialize(config: ProviderConfig): Promise<void>;

  /**
   * Check if provider connection is healthy
   */
  checkHealth(): Promise<ProviderHealthStatus>;

  /**
   * Get provider metadata/info
   */
  getInfo(): ProviderConfig;
}

/**
 * Interface for polling-based providers
 * These providers are called on a schedule to fetch new data
 */
export interface IPollingProvider extends IProvider {
  readonly type: typeof ProviderType.POLLING;

  /**
   * Fetch data from the provider
   * @param since - Optional timestamp to fetch only records after this time
   * @param cursor - Optional cursor for pagination
   */
  fetchData(since?: Date, cursor?: string): Promise<ProviderFetchResult>;

  /**
   * Get the recommended polling interval in milliseconds
   */
  getPollingInterval(): number;
}

/**
 * Interface for webhook-based providers
 * These providers push data to our system via webhooks
 */
export interface IWebhookProvider extends IProvider {
  readonly type: typeof ProviderType.WEBHOOK;

  /**
   * Validate incoming webhook signature/authenticity
   */
  validateWebhook(
    payload: any,
    headers: Record<string, string>,
  ): Promise<boolean>;

  /**
   * Parse webhook payload into raw provider data
   */
  parseWebhook(payload: any): Promise<RawProviderData[]>;

  /**
   * Get the webhook event type from headers/payload
   */
  getWebhookEventType(payload: any, headers: Record<string, string>): string;
}

/**
 * Type guard to check if provider is polling-based
 */
export function isPollingProvider(provider: IProvider): provider is IPollingProvider {
  return provider.type === ProviderType.POLLING;
}

/**
 * Type guard to check if provider is webhook-based
 */
export function isWebhookProvider(provider: IProvider): provider is IWebhookProvider {
  return provider.type === ProviderType.WEBHOOK;
}
