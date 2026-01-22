import { Injectable, OnModuleInit } from '@nestjs/common';
import { Cron, CronExpression, SchedulerRegistry } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../common/prisma/prisma.service';
import { LoggerService } from '../common/logger/logger.service';
import { IngestionService } from './ingestion.service';
import { ProviderRegistry } from '../providers/providers.registry';
import { TriggerSource, IngestionType, ProviderStatus } from '@prisma/client';

/**
 * Polling Scheduler
 * 
 * Manages scheduled data fetching for polling-based providers.
 * - Runs on a configurable interval
 * - Only polls active providers
 * - Respects provider-specific polling intervals
 * - Tracks last poll time to fetch incremental updates
 */
@Injectable()
export class PollingScheduler implements OnModuleInit {
  private isPollingEnabled = true;

  constructor(
    private readonly schedulerRegistry: SchedulerRegistry,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly ingestionService: IngestionService,
    private readonly registry: ProviderRegistry,
  ) {}

  onModuleInit() {
    this.logger.log('Polling scheduler initialized', 'PollingScheduler');
  }

  /**
   * Main polling job - runs every 30 seconds by default
   * Checks which providers need polling and triggers ingestion
   */
  @Cron(CronExpression.EVERY_30_SECONDS, {
    name: 'provider-polling',
  })
  async handlePolling() {
    if (!this.isPollingEnabled) {
      return;
    }

    try {
      // Get all active polling providers
      const providers = await this.prisma.provider.findMany({
        where: {
          type: 'POLLING',
          status: ProviderStatus.ACTIVE,
        },
      });

      for (const provider of providers) {
        await this.pollProvider(provider.code, provider.lastSuccessAt);
      }
    } catch (error) {
      this.logger.logError(error, {
        operation: 'polling_scheduler',
      });
    }
  }

  /**
   * Poll a specific provider
   */
  private async pollProvider(
    providerCode: string,
    lastSuccessAt: Date | null,
  ): Promise<void> {
    const providerInstance = this.registry.getPollingProvider(providerCode);
    if (!providerInstance) {
      return;
    }

    // Check if enough time has passed since last poll
    const pollingInterval = providerInstance.getPollingInterval();
    const now = Date.now();
    const lastPoll = lastSuccessAt?.getTime() || 0;

    if (now - lastPoll < pollingInterval) {
      return; // Not time to poll yet
    }

    this.logger.logProvider('polling_triggered', providerCode, {
      lastSuccessAt: lastSuccessAt?.toISOString(),
      pollingInterval,
    });

    try {
      await this.ingestionService.runIngestion(providerCode, {
        type: IngestionType.INCREMENTAL,
        triggerSource: TriggerSource.SCHEDULED,
        since: lastSuccessAt || undefined,
      });
    } catch (error) {
      this.logger.logError(error, {
        operation: 'poll_provider',
        providerId: providerCode,
      });
    }
  }

  /**
   * Enable polling
   */
  enablePolling(): void {
    this.isPollingEnabled = true;
    this.logger.log('Polling enabled', 'PollingScheduler');
  }

  /**
   * Disable polling
   */
  disablePolling(): void {
    this.isPollingEnabled = false;
    this.logger.log('Polling disabled', 'PollingScheduler');
  }

  /**
   * Get polling status
   */
  isEnabled(): boolean {
    return this.isPollingEnabled;
  }

  /**
   * Manually trigger polling for a provider
   */
  async triggerPoll(providerCode: string): Promise<void> {
    const provider = await this.prisma.provider.findUnique({
      where: { code: providerCode },
    });

    if (!provider) {
      throw new Error(`Provider ${providerCode} not found`);
    }

    await this.pollProvider(providerCode, provider.lastSuccessAt);
  }
}
