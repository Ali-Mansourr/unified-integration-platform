import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderType } from '@prisma/client';
import {
  IPollingProvider,
  ProviderConfig,
  ProviderFetchResult,
  ProviderHealthStatus,
  RawProviderData,
} from '../../interfaces/provider.interface';
import { LoggerService } from '../../../common/logger/logger.service';
import { ShopifyOrderPayload } from './shopify.types';
import { mockShopifyOrders, generateMockShopifyOrder } from './shopify.mock-data';

/**
 * Mock Shopify Provider - Polling-based integration
 * 
 * In production, this would connect to Shopify's REST/GraphQL API.
 * For demonstration, we use mock data that simulates real Shopify responses.
 */
@Injectable()
export class ShopifyProvider implements IPollingProvider {
  readonly code = 'shopify';
  readonly type = ProviderType.POLLING;

  private config: ProviderConfig | null = null;
  private pollingIntervalMs = 30000;

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  async initialize(config: ProviderConfig): Promise<void> {
    this.config = config;
    this.pollingIntervalMs =
      config.settings?.pollingIntervalMs ||
      this.configService.get<number>('polling.intervalMs') ||
      30000;

    this.logger.logProvider('initialized', this.code, {
      pollingIntervalMs: this.pollingIntervalMs,
    });
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    const startTime = Date.now();

    try {
      // In production: Make a lightweight API call to verify connection
      // Simulating API call with random latency
      await this.simulateApiCall(50, 200);

      const latency = Date.now() - startTime;
      return {
        isHealthy: true,
        latency,
        lastCheck: new Date(),
        details: {
          apiVersion: '2024-01',
          rateLimit: { remaining: 38, limit: 40 },
        },
      };
    } catch (error) {
      return {
        isHealthy: false,
        latency: Date.now() - startTime,
        lastCheck: new Date(),
        details: { error: error.message },
      };
    }
  }

  getInfo(): ProviderConfig {
    if (!this.config) {
      throw new Error('Provider not initialized');
    }
    return this.config;
  }

  getPollingInterval(): number {
    return this.pollingIntervalMs;
  }

  async fetchData(since?: Date, cursor?: string): Promise<ProviderFetchResult<ShopifyOrderPayload>> {
    const startTime = Date.now();

    try {
      this.logger.logProvider('fetch_started', this.code, {
        since: since?.toISOString(),
        cursor,
      });

      // Simulate API latency
      await this.simulateApiCall(100, 500);

      // Simulate random failures (5% chance) for testing retry logic
      if (Math.random() < 0.05) {
        throw new Error('Simulated Shopify API timeout');
      }

      // Get mock data - in production this would be an actual API call
      const orders = this.getMockOrders(since, cursor);
      
      const rawData: RawProviderData<ShopifyOrderPayload>[] = orders.map((order) => ({
        externalId: order.id.toString(),
        payload: order,
        receivedAt: new Date(),
        metadata: {
          source: 'shopify',
          apiVersion: '2024-01',
        },
      }));

      const responseTime = Date.now() - startTime;
      
      this.logger.logProvider('fetch_completed', this.code, {
        recordCount: rawData.length,
        responseTime,
      });

      return {
        success: true,
        data: rawData,
        hasMore: rawData.length >= 50, // Pagination threshold
        cursor: rawData.length >= 50 ? orders[orders.length - 1]?.id.toString() : undefined,
        metadata: {
          responseTime,
          recordCount: rawData.length,
        },
      };
    } catch (error) {
      this.logger.logError(error, {
        operation: 'shopify_fetch',
        providerId: this.code,
      });

      return {
        success: false,
        data: [],
        error: {
          code: 'FETCH_ERROR',
          message: error.message,
          retryable: this.isRetryableError(error),
        },
        metadata: {
          responseTime: Date.now() - startTime,
          recordCount: 0,
        },
      };
    }
  }

  /**
   * Get mock orders - simulates Shopify API response
   */
  private getMockOrders(since?: Date, cursor?: string): ShopifyOrderPayload[] {
    let orders = [...mockShopifyOrders];

    // Filter by date if provided
    if (since) {
      orders = orders.filter((o) => new Date(o.created_at) > since);
    }

    // Apply cursor-based pagination
    if (cursor) {
      const cursorIndex = orders.findIndex((o) => o.id.toString() === cursor);
      if (cursorIndex !== -1) {
        orders = orders.slice(cursorIndex + 1);
      }
    }

    // Add some dynamic orders occasionally
    if (Math.random() < 0.3) {
      orders.push(generateMockShopifyOrder());
    }

    // Return max 50 orders per request (like real Shopify API)
    return orders.slice(0, 50);
  }

  /**
   * Simulate API call latency
   */
  private async simulateApiCall(minMs: number, maxMs: number): Promise<void> {
    const delay = Math.floor(Math.random() * (maxMs - minMs)) + minMs;
    return new Promise((resolve) => setTimeout(resolve, delay));
  }

  /**
   * Check if error is retryable
   */
  private isRetryableError(error: Error): boolean {
    const retryableMessages = ['timeout', 'rate limit', 'connection', '5'];
    return retryableMessages.some((msg) =>
      error.message.toLowerCase().includes(msg),
    );
  }
}
