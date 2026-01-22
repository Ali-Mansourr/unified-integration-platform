import { Injectable } from '@nestjs/common';
import { InjectQueue, Process, Processor } from '@nestjs/bull';
import { Job, Queue } from 'bull';
import { PrismaService } from '../common/prisma/prisma.service';
import { LoggerService } from '../common/logger/logger.service';
import { IngestionService } from './ingestion.service';
import { IngestionStatus, TriggerSource, IngestionType } from '@prisma/client';

/**
 * Job payload for retry
 */
interface RetryJobPayload {
  ingestionRunId: string;
  providerCode: string;
  attempt: number;
}

/**
 * Retry Processor
 * 
 * Handles retry logic for failed ingestion runs using BullMQ.
 * - Configurable retry attempts with exponential backoff
 * - Separate queue for retry jobs
 * - Tracks retry history
 */
@Injectable()
@Processor('ingestion-retry')
export class RetryProcessor {
  constructor(
    @InjectQueue('ingestion-retry') private retryQueue: Queue,
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly ingestionService: IngestionService,
  ) {}

  /**
   * Queue a failed ingestion run for retry
   */
  async queueRetry(
    ingestionRunId: string,
    providerCode: string,
    delay?: number,
  ): Promise<void> {
    const job = await this.retryQueue.add(
      'retry-ingestion',
      {
        ingestionRunId,
        providerCode,
        attempt: 1,
      } as RetryJobPayload,
      {
        delay: delay || 5000, // Default 5 second delay
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 10000, // Base delay of 10 seconds
        },
        removeOnComplete: true,
        removeOnFail: false,
      },
    );

    this.logger.logIngestion('retry_queued', {
      ingestionRunId,
      providerCode,
      jobId: job.id,
    });

    // Update ingestion run status
    await this.prisma.ingestionRun.update({
      where: { id: ingestionRunId },
      data: { status: IngestionStatus.RETRYING },
    });
  }

  /**
   * Process retry job
   */
  @Process('retry-ingestion')
  async handleRetry(job: Job<RetryJobPayload>): Promise<void> {
    const { ingestionRunId, providerCode, attempt } = job.data;

    this.logger.logIngestion('retry_started', {
      ingestionRunId,
      providerCode,
      attempt,
      jobId: job.id,
    });

    try {
      // Get the original ingestion run
      const originalRun = await this.prisma.ingestionRun.findUnique({
        where: { id: ingestionRunId },
        include: { provider: true },
      });

      if (!originalRun) {
        throw new Error(`Ingestion run ${ingestionRunId} not found`);
      }

      // Run new ingestion
      const newRun = await this.ingestionService.runIngestion(providerCode, {
        type: IngestionType.MANUAL_RETRY,
        triggerSource: TriggerSource.RETRY,
      });

      this.logger.logIngestion('retry_completed', {
        originalRunId: ingestionRunId,
        newRunId: newRun.id,
        status: newRun.status,
      });
    } catch (error) {
      this.logger.logError(error, {
        operation: 'retry_processor',
        ingestionRunId,
        metadata: { attempt },
      });

      // Rethrow to trigger Bull's retry mechanism
      throw error;
    }
  }

  /**
   * Handle failed retry job
   */
  async handleFailedRetry(job: Job<RetryJobPayload>, error: Error): Promise<void> {
    const { ingestionRunId, providerCode, attempt } = job.data;

    this.logger.logIngestion('retry_failed', {
      ingestionRunId,
      providerCode,
      attempt,
      error: error.message,
    });

    // Mark as permanently failed after max retries
    if (job.attemptsMade >= (job.opts.attempts || 3)) {
      await this.prisma.ingestionRun.update({
        where: { id: ingestionRunId },
        data: {
          status: IngestionStatus.FAILED,
          errorMessage: `Retry failed after ${job.attemptsMade} attempts: ${error.message}`,
        },
      });
    }
  }

  /**
   * Get pending retry jobs
   */
  async getPendingRetries(): Promise<Job<RetryJobPayload>[]> {
    const [waiting, delayed] = await Promise.all([
      this.retryQueue.getWaiting(),
      this.retryQueue.getDelayed(),
    ]);

    return [...waiting, ...delayed];
  }

  /**
   * Cancel a pending retry
   */
  async cancelRetry(jobId: string): Promise<boolean> {
    const job = await this.retryQueue.getJob(jobId);
    if (job) {
      await job.remove();
      this.logger.logIngestion('retry_cancelled', { jobId });
      return true;
    }
    return false;
  }

  /**
   * Get retry queue stats
   */
  async getQueueStats(): Promise<{
    waiting: number;
    active: number;
    delayed: number;
    failed: number;
    completed: number;
  }> {
    const counts = await this.retryQueue.getJobCounts();
    return {
      waiting: counts.waiting,
      active: counts.active,
      delayed: counts.delayed,
      failed: counts.failed,
      completed: counts.completed,
    };
  }
}
