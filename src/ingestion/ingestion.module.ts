import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { IngestionController } from './ingestion.controller';
import { WebhookController } from './webhook.controller';
import { IngestionService } from './ingestion.service';
import { PollingScheduler } from './polling.scheduler';
import { RetryProcessor } from './retry.processor';
import { ProvidersModule } from '../providers/providers.module';

@Module({
  imports: [
    ProvidersModule,
    BullModule.registerQueue({
      name: 'ingestion-retry',
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 1000,
      },
    }),
  ],
  controllers: [IngestionController, WebhookController],
  providers: [IngestionService, PollingScheduler, RetryProcessor],
  exports: [IngestionService],
})
export class IngestionModule {}
