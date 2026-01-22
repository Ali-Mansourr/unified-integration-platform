import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ProviderType } from '@prisma/client';
import * as crypto from 'crypto';
import {
  IWebhookProvider,
  ProviderConfig,
  ProviderHealthStatus,
  RawProviderData,
} from '../../interfaces/provider.interface';
import { LoggerService } from '../../../common/logger/logger.service';
import { WooCommerceOrderPayload, WooCommerceWebhookEvent } from './woocommerce.types';

/**
 * Mock WooCommerce Provider - Webhook-based integration
 * 
 * In production, this would receive webhooks from WooCommerce stores.
 * For demonstration, we implement webhook validation and parsing.
 */
@Injectable()
export class WooCommerceProvider implements IWebhookProvider {
  readonly code = 'woocommerce';
  readonly type = ProviderType.WEBHOOK;

  private config: ProviderConfig | null = null;
  private webhookSecret: string = '';

  constructor(
    private readonly configService: ConfigService,
    private readonly logger: LoggerService,
  ) {}

  async initialize(config: ProviderConfig): Promise<void> {
    this.config = config;
    this.webhookSecret =
      config.settings?.webhookSecret ||
      this.configService.get<string>('providers.woocommerce.webhookSecret') ||
      'mock-webhook-secret';

    this.logger.logProvider('initialized', this.code, {
      webhookSecretConfigured: !!this.webhookSecret,
    });
  }

  async checkHealth(): Promise<ProviderHealthStatus> {
    // Webhook providers don't actively connect to external services
    // Health is determined by recent webhook activity
    return {
      isHealthy: true,
      lastCheck: new Date(),
      details: {
        type: 'webhook',
        webhookEndpoint: '/api/v1/webhooks/woocommerce',
        supportedEvents: [
          'order.created',
          'order.updated',
          'order.deleted',
        ],
      },
    };
  }

  getInfo(): ProviderConfig {
    if (!this.config) {
      throw new Error('Provider not initialized');
    }
    return this.config;
  }

  /**
   * Validate webhook signature using HMAC-SHA256
   * WooCommerce signs webhooks with a shared secret
   */
  async validateWebhook(
    payload: any,
    headers: Record<string, string>,
  ): Promise<boolean> {
    const signature = headers['x-wc-webhook-signature'];
    
    if (!signature) {
      this.logger.warn('Webhook received without signature', 'WooCommerceProvider');
      return false;
    }

    try {
      // WooCommerce uses HMAC-SHA256 base64 encoded
      const payloadString = typeof payload === 'string' 
        ? payload 
        : JSON.stringify(payload);
      
      const expectedSignature = crypto
        .createHmac('sha256', this.webhookSecret)
        .update(payloadString)
        .digest('base64');

      const isValid = crypto.timingSafeEqual(
        Buffer.from(signature),
        Buffer.from(expectedSignature),
      );

      if (!isValid) {
        this.logger.warn('Webhook signature validation failed', 'WooCommerceProvider');
      }

      return isValid;
    } catch (error) {
      this.logger.logError(error, {
        operation: 'webhook_validation',
        providerId: this.code,
      });
      return false;
    }
  }

  /**
   * Parse webhook payload into raw provider data
   */
  async parseWebhook(payload: any): Promise<RawProviderData<WooCommerceOrderPayload>[]> {
    // WooCommerce sends single order per webhook
    const order = payload as WooCommerceOrderPayload;

    if (!order || !order.id) {
      throw new Error('Invalid webhook payload: missing order ID');
    }

    this.logger.logProvider('webhook_parsed', this.code, {
      orderId: order.id,
      orderNumber: order.number,
      status: order.status,
    });

    return [
      {
        externalId: order.id.toString(),
        payload: order,
        receivedAt: new Date(),
        metadata: {
          source: 'woocommerce',
          webhookEvent: 'order.updated',
        },
      },
    ];
  }

  /**
   * Extract event type from webhook headers
   */
  getWebhookEventType(payload: any, headers: Record<string, string>): string {
    // WooCommerce sends event type in headers
    const topic = headers['x-wc-webhook-topic'] || 'unknown';
    const resource = headers['x-wc-webhook-resource'] || 'unknown';

    return `${resource}.${topic}`;
  }

  /**
   * Generate a test webhook payload (for development/testing)
   */
  generateTestWebhook(event: WooCommerceWebhookEvent): {
    payload: WooCommerceOrderPayload;
    headers: Record<string, string>;
  } {
    const payload = this.generateMockOrder(event);
    const payloadString = JSON.stringify(payload);
    
    const signature = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(payloadString)
      .digest('base64');

    return {
      payload,
      headers: {
        'x-wc-webhook-signature': signature,
        'x-wc-webhook-topic': event,
        'x-wc-webhook-resource': 'order',
        'x-wc-webhook-event': event,
        'x-wc-webhook-id': `webhook_${Date.now()}`,
        'content-type': 'application/json',
      },
    };
  }

  /**
   * Generate mock order data
   */
  private generateMockOrder(event: WooCommerceWebhookEvent): WooCommerceOrderPayload {
    const orderId = Math.floor(Math.random() * 100000);
    const orderNumber = `WC-${orderId}`;
    
    const statusMap: Record<WooCommerceWebhookEvent, string> = {
      'order.created': 'pending',
      'order.updated': 'processing',
      'order.deleted': 'cancelled',
    };

    return {
      id: orderId,
      number: orderNumber,
      status: statusMap[event] || 'pending',
      currency: 'USD',
      date_created: new Date().toISOString(),
      date_modified: new Date().toISOString(),
      date_completed: null,
      total: '125.99',
      subtotal: '115.99',
      total_tax: '10.00',
      shipping_total: '0.00',
      discount_total: '0.00',
      payment_method: 'stripe',
      payment_method_title: 'Credit Card (Stripe)',
      transaction_id: `ch_${Date.now()}`,
      customer_id: Math.floor(Math.random() * 10000),
      billing: {
        first_name: 'Test',
        last_name: 'Customer',
        company: '',
        address_1: '123 Test Street',
        address_2: '',
        city: 'Test City',
        state: 'TS',
        postcode: '12345',
        country: 'US',
        email: 'test@example.com',
        phone: '+1-555-000-0000',
      },
      shipping: {
        first_name: 'Test',
        last_name: 'Customer',
        company: '',
        address_1: '123 Test Street',
        address_2: '',
        city: 'Test City',
        state: 'TS',
        postcode: '12345',
        country: 'US',
      },
      line_items: [
        {
          id: Math.floor(Math.random() * 100000),
          name: 'Test Product',
          product_id: 100,
          variation_id: 0,
          quantity: 2,
          subtotal: '115.99',
          total: '115.99',
          sku: 'TEST-001',
          price: 57.995,
        },
      ],
      meta_data: [],
    };
  }
}
