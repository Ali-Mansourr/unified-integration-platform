import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { LoggerService } from '../common/logger/logger.service';
import { ProviderRegistry } from '../providers/providers.registry';
import {
  RawProviderData,
  isPollingProvider,
} from '../providers/interfaces/provider.interface';
import {
  CanonicalOrder,
  NormalizationResult,
} from '../providers/interfaces/normalizer.interface';
import {
  IngestionRun,
  IngestionStatus,
  IngestionType,
  TriggerSource,
  ErrorType,
} from '@prisma/client';
import * as crypto from 'crypto';

/**
 * Core Ingestion Service
 * 
 * Handles the complete ingestion pipeline:
 * 1. Fetch/receive data from providers
 * 2. Store raw payloads (for replay)
 * 3. Validate incoming data
 * 4. Normalize to canonical model
 * 5. Persist to database
 * 6. Track status and errors
 */
@Injectable()
export class IngestionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly registry: ProviderRegistry,
  ) {}

  /**
   * Run ingestion for a specific provider
   */
  async runIngestion(
    providerCode: string,
    options: {
      type?: IngestionType;
      triggerSource?: TriggerSource;
      since?: Date;
    } = {},
  ): Promise<IngestionRun> {
    const provider = await this.prisma.provider.findUnique({
      where: { code: providerCode },
    });

    if (!provider) {
      throw new Error(`Provider ${providerCode} not found`);
    }

    const providerInstance = this.registry.getProvider(providerCode);
    if (!providerInstance || !isPollingProvider(providerInstance)) {
      throw new Error(`Provider ${providerCode} is not a polling provider`);
    }

    // Create ingestion run record
    const ingestionRun = await this.prisma.ingestionRun.create({
      data: {
        providerId: provider.id,
        type: options.type || IngestionType.INCREMENTAL,
        status: IngestionStatus.IN_PROGRESS,
        triggerSource: options.triggerSource || TriggerSource.MANUAL,
      },
    });

    this.logger.logIngestion('run_started', {
      runId: ingestionRun.id,
      providerId: provider.id,
      providerCode,
      type: ingestionRun.type,
    });

    try {
      // Fetch data from provider
      const fetchResult = await providerInstance.fetchData(options.since);

      if (!fetchResult.success) {
        return this.failIngestionRun(ingestionRun.id, {
          errorType: ErrorType.PROVIDER_ERROR,
          errorMessage: fetchResult.error?.message || 'Unknown fetch error',
          errorDetails: fetchResult.error,
        });
      }

      // Update records received count
      await this.prisma.ingestionRun.update({
        where: { id: ingestionRun.id },
        data: { recordsReceived: fetchResult.data.length },
      });

      // Process each record
      const results = await this.processRecords(
        provider.id,
        providerCode,
        ingestionRun.id,
        fetchResult.data,
      );

      // Complete the ingestion run
      const finalStatus =
        results.failed > 0
          ? IngestionStatus.PARTIALLY_COMPLETED
          : IngestionStatus.COMPLETED;

      const completedRun = await this.prisma.ingestionRun.update({
        where: { id: ingestionRun.id },
        data: {
          status: finalStatus,
          completedAt: new Date(),
          recordsProcessed: results.processed,
          recordsFailed: results.failed,
        },
      });

      // Update provider success status
      await this.prisma.provider.update({
        where: { id: provider.id },
        data: {
          lastSuccessAt: new Date(),
          consecutiveFailures: 0,
        },
      });

      this.logger.logIngestion('run_completed', {
        runId: ingestionRun.id,
        status: finalStatus,
        recordsProcessed: results.processed,
        recordsFailed: results.failed,
      });

      return completedRun;
    } catch (error) {
      this.logger.logError(error, {
        operation: 'ingestion_run',
        providerId: provider.id,
        ingestionRunId: ingestionRun.id,
      });

      return this.failIngestionRun(ingestionRun.id, {
        errorType: ErrorType.PROCESSING_ERROR,
        errorMessage: error.message,
        errorDetails: { stack: error.stack },
      });
    }
  }

  /**
   * Process webhook data
   */
  async processWebhook(
    providerCode: string,
    rawData: RawProviderData[],
  ): Promise<IngestionRun> {
    const provider = await this.prisma.provider.findUnique({
      where: { code: providerCode },
    });

    if (!provider) {
      throw new Error(`Provider ${providerCode} not found`);
    }

    // Create ingestion run for webhook
    const ingestionRun = await this.prisma.ingestionRun.create({
      data: {
        providerId: provider.id,
        type: IngestionType.WEBHOOK_EVENT,
        status: IngestionStatus.IN_PROGRESS,
        triggerSource: TriggerSource.WEBHOOK,
        recordsReceived: rawData.length,
      },
    });

    this.logger.logIngestion('webhook_received', {
      runId: ingestionRun.id,
      providerCode,
      recordCount: rawData.length,
    });

    try {
      const results = await this.processRecords(
        provider.id,
        providerCode,
        ingestionRun.id,
        rawData,
      );

      const finalStatus =
        results.failed > 0
          ? IngestionStatus.PARTIALLY_COMPLETED
          : IngestionStatus.COMPLETED;

      return this.prisma.ingestionRun.update({
        where: { id: ingestionRun.id },
        data: {
          status: finalStatus,
          completedAt: new Date(),
          recordsProcessed: results.processed,
          recordsFailed: results.failed,
        },
      });
    } catch (error) {
      return this.failIngestionRun(ingestionRun.id, {
        errorType: ErrorType.PROCESSING_ERROR,
        errorMessage: error.message,
      });
    }
  }

  /**
   * Process a batch of records
   */
  private async processRecords(
    providerId: string,
    providerCode: string,
    ingestionRunId: string,
    records: RawProviderData[],
  ): Promise<{ processed: number; failed: number }> {
    const normalizer = this.registry.getNormalizer(providerCode);
    if (!normalizer) {
      throw new Error(`No normalizer found for provider ${providerCode}`);
    }

    let processed = 0;
    let failed = 0;

    for (const record of records) {
      try {
        // Store raw payload
        const payloadHash = this.hashPayload(record.payload);
        const rawPayload = await this.storeRawPayload(
          providerId,
          ingestionRunId,
          record,
          payloadHash,
        );

        // Check for schema drift
        const schemaInfo = normalizer.extractSchemaInfo(record.payload);
        
        // Normalize data
        const normalizationResult = normalizer.normalize(record.payload);

        if (!normalizationResult.success || !normalizationResult.data) {
          await this.recordError(ingestionRunId, {
            type: ErrorType.VALIDATION_ERROR,
            message: 'Normalization failed',
            details: normalizationResult.errors,
            recordExternalId: record.externalId,
            rawPayload: record.payload,
          });
          failed++;
          continue;
        }

        // Save canonical order
        await this.saveCanonicalOrder(
          providerId,
          normalizationResult.data,
        );

        // Mark raw payload as processed
        await this.prisma.rawPayload.update({
          where: { id: rawPayload.id },
          data: {
            processed: true,
            processedAt: new Date(),
            schemaVersion: schemaInfo.version,
          },
        });

        processed++;
      } catch (error) {
        this.logger.logError(error, {
          operation: 'process_record',
          providerId,
          ingestionRunId,
          metadata: { externalId: record.externalId },
        });

        await this.recordError(ingestionRunId, {
          type: ErrorType.PROCESSING_ERROR,
          message: error.message,
          stackTrace: error.stack,
          recordExternalId: record.externalId,
          rawPayload: record.payload,
        });

        failed++;
      }
    }

    return { processed, failed };
  }

  /**
   * Store raw payload for replay capability
   */
  private async storeRawPayload(
    providerId: string,
    ingestionRunId: string,
    record: RawProviderData,
    payloadHash: string,
  ) {
    return this.prisma.rawPayload.upsert({
      where: {
        providerId_externalId: {
          providerId,
          externalId: record.externalId,
        },
      },
      update: {
        payload: record.payload,
        payloadHash,
        ingestionRunId,
        processed: false,
      },
      create: {
        providerId,
        ingestionRunId,
        externalId: record.externalId,
        payload: record.payload,
        payloadHash,
      },
    });
  }

  /**
   * Save/update canonical order
   */
  private async saveCanonicalOrder(
    providerId: string,
    order: CanonicalOrder,
  ): Promise<void> {
    // Upsert order
    const savedOrder = await this.prisma.order.upsert({
      where: {
        providerId_externalId: {
          providerId,
          externalId: order.externalId,
        },
      },
      update: {
        externalNumber: order.externalNumber,
        status: order.status,
        currency: order.currency,
        subtotal: order.subtotal,
        taxAmount: order.taxAmount,
        shippingAmount: order.shippingAmount,
        discountAmount: order.discountAmount,
        totalAmount: order.totalAmount,
        customerEmail: order.customerEmail,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        shippingAddress: order.shippingAddress as any,
        billingAddress: order.billingAddress as any,
        orderedAt: order.orderedAt,
        paidAt: order.paidAt,
        shippedAt: order.shippedAt,
        deliveredAt: order.deliveredAt,
        cancelledAt: order.cancelledAt,
      },
      create: {
        providerId,
        externalId: order.externalId,
        externalNumber: order.externalNumber,
        status: order.status,
        currency: order.currency,
        subtotal: order.subtotal,
        taxAmount: order.taxAmount,
        shippingAmount: order.shippingAmount,
        discountAmount: order.discountAmount,
        totalAmount: order.totalAmount,
        customerEmail: order.customerEmail,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        shippingAddress: order.shippingAddress as any,
        billingAddress: order.billingAddress as any,
        orderedAt: order.orderedAt,
        paidAt: order.paidAt,
        shippedAt: order.shippedAt,
        deliveredAt: order.deliveredAt,
        cancelledAt: order.cancelledAt,
      },
    });

    // Delete existing items and recreate
    await this.prisma.orderItem.deleteMany({
      where: { orderId: savedOrder.id },
    });

    // Create order items
    await this.prisma.orderItem.createMany({
      data: order.items.map((item) => ({
        orderId: savedOrder.id,
        externalId: item.externalId,
        sku: item.sku,
        name: item.name,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        totalPrice: item.totalPrice,
        attributes: item.attributes || {},
      })),
    });
  }

  /**
   * Record an ingestion error
   */
  private async recordError(
    ingestionRunId: string,
    error: {
      type: ErrorType;
      message: string;
      details?: any;
      stackTrace?: string;
      recordExternalId?: string;
      rawPayload?: any;
    },
  ): Promise<void> {
    await this.prisma.ingestionError.create({
      data: {
        ingestionRunId,
        type: error.type,
        message: error.message,
        details: error.details,
        stackTrace: error.stackTrace,
        recordExternalId: error.recordExternalId,
        rawPayload: error.rawPayload,
      },
    });
  }

  /**
   * Mark ingestion run as failed
   */
  private async failIngestionRun(
    runId: string,
    error: {
      errorType: ErrorType;
      errorMessage: string;
      errorDetails?: any;
    },
  ): Promise<IngestionRun> {
    const run = await this.prisma.ingestionRun.update({
      where: { id: runId },
      data: {
        status: IngestionStatus.FAILED,
        completedAt: new Date(),
        errorType: error.errorType,
        errorMessage: error.errorMessage,
        errorDetails: error.errorDetails,
      },
    });

    // Update provider failure status
    await this.prisma.provider.update({
      where: { id: run.providerId },
      data: {
        lastFailureAt: new Date(),
        consecutiveFailures: { increment: 1 },
      },
    });

    this.logger.logIngestion('run_failed', {
      runId,
      errorType: error.errorType,
      errorMessage: error.errorMessage,
    });

    return run;
  }

  /**
   * Hash payload for deduplication
   */
  private hashPayload(payload: any): string {
    return crypto
      .createHash('sha256')
      .update(JSON.stringify(payload))
      .digest('hex');
  }

  /**
   * Get ingestion run by ID
   */
  async getIngestionRun(id: string): Promise<IngestionRun | null> {
    return this.prisma.ingestionRun.findUnique({
      where: { id },
      include: {
        provider: true,
        errors: true,
      },
    });
  }

  /**
   * Get recent ingestion runs
   */
  async getRecentRuns(options: {
    providerId?: string;
    status?: IngestionStatus;
    limit?: number;
  } = {}): Promise<IngestionRun[]> {
    return this.prisma.ingestionRun.findMany({
      where: {
        ...(options.providerId && { providerId: options.providerId }),
        ...(options.status && { status: options.status }),
      },
      include: {
        provider: true,
      },
      orderBy: { startedAt: 'desc' },
      take: options.limit || 50,
    });
  }
}
