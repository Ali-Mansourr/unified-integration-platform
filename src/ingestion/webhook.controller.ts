import {
  Controller,
  Post,
  Body,
  Headers,
  Param,
  HttpCode,
  HttpStatus,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from '@nestjs/swagger';
import { IngestionService } from './ingestion.service';
import { ProviderRegistry } from '../providers/providers.registry';
import { LoggerService } from '../common/logger/logger.service';

/**
 * Webhook Controller
 * 
 * Receives webhook events from external providers.
 * Each provider has its own endpoint for webhook delivery.
 */
@ApiTags('webhooks')
@Controller('webhooks')
export class WebhookController {
  constructor(
    private readonly ingestionService: IngestionService,
    private readonly registry: ProviderRegistry,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Generic webhook endpoint for any provider
   */
  @Post(':providerCode')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive webhook from provider' })
  @ApiParam({ name: 'providerCode', example: 'woocommerce' })
  @ApiResponse({ status: 200, description: 'Webhook processed successfully' })
  @ApiResponse({ status: 400, description: 'Invalid webhook payload' })
  @ApiResponse({ status: 401, description: 'Invalid webhook signature' })
  async handleWebhook(
    @Param('providerCode') providerCode: string,
    @Body() payload: any,
    @Headers() headers: Record<string, string>,
  ) {
    this.logger.logProvider('webhook_received', providerCode, {
      headers: this.sanitizeHeaders(headers),
      payloadSize: JSON.stringify(payload).length,
    });

    // Get webhook provider
    const provider = this.registry.getWebhookProvider(providerCode);
    if (!provider) {
      throw new BadRequestException(`Provider ${providerCode} not found or is not a webhook provider`);
    }

    // Validate webhook signature
    const isValid = await provider.validateWebhook(payload, headers);
    if (!isValid) {
      this.logger.warn(
        `Invalid webhook signature for provider ${providerCode}`,
        'WebhookController',
      );
      throw new UnauthorizedException('Invalid webhook signature');
    }

    // Parse webhook payload
    const rawData = await provider.parseWebhook(payload);
    const eventType = provider.getWebhookEventType(payload, headers);

    this.logger.logProvider('webhook_validated', providerCode, {
      eventType,
      recordCount: rawData.length,
    });

    // Process webhook data through ingestion pipeline
    const ingestionRun = await this.ingestionService.processWebhook(providerCode, rawData);

    return {
      success: true,
      message: 'Webhook processed',
      data: {
        ingestionRunId: ingestionRun.id,
        status: ingestionRun.status,
        recordsProcessed: ingestionRun.recordsProcessed,
        recordsFailed: ingestionRun.recordsFailed,
      },
    };
  }

  /**
   * WooCommerce-specific webhook endpoint (alias)
   */
  @Post('woocommerce/order')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive WooCommerce order webhook' })
  async handleWooCommerceOrderWebhook(
    @Body() payload: any,
    @Headers() headers: Record<string, string>,
  ) {
    return this.handleWebhook('woocommerce', payload, headers);
  }

  /**
   * Test webhook endpoint (for development)
   */
  @Post('test/:providerCode')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Send test webhook (development only)' })
  async sendTestWebhook(@Param('providerCode') providerCode: string) {
    if (process.env.NODE_ENV === 'production') {
      throw new BadRequestException('Test webhooks are disabled in production');
    }

    const provider = this.registry.getWebhookProvider(providerCode);
    if (!provider) {
      throw new BadRequestException(`Provider ${providerCode} not found`);
    }

    // Generate test webhook
    const wooProvider = provider as any;
    if (typeof wooProvider.generateTestWebhook !== 'function') {
      throw new BadRequestException('Provider does not support test webhooks');
    }

    const testWebhook = wooProvider.generateTestWebhook('order.created');
    
    // Process as normal webhook
    return this.handleWebhook(
      providerCode,
      testWebhook.payload,
      testWebhook.headers,
    );
  }

  /**
   * Sanitize headers for logging (remove sensitive data)
   */
  private sanitizeHeaders(headers: Record<string, string>): Record<string, string> {
    const sensitiveKeys = ['authorization', 'x-wc-webhook-signature', 'x-api-key'];
    const sanitized = { ...headers };

    for (const key of sensitiveKeys) {
      if (sanitized[key]) {
        sanitized[key] = '[REDACTED]';
      }
    }

    return sanitized;
  }
}
