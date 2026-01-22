import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { BullModule } from '@nestjs/bull';

// Core modules
import { PrismaModule } from './common/prisma/prisma.module';
import { LoggerModule } from './common/logger/logger.module';

// Feature modules
import { AuthModule } from './auth/auth.module';
import { ProvidersModule } from './providers/providers.module';
import { IngestionModule } from './ingestion/ingestion.module';
import { OrdersModule } from './orders/orders.module';
import { HealthModule } from './health/health.module';
import { MetricsModule } from './metrics/metrics.module';

// Configuration
import configuration from './config/configuration';
import { validate } from './config/env.validation';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
      validate,
      envFilePath: ['.env.local', '.env'],
    }),

    // Scheduling for polling providers
    ScheduleModule.forRoot(),

    // Queue for async processing and retries
    BullModule.forRoot({
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379', 10),
      },
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 1000,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
      },
    }),

    // Core
    PrismaModule,
    LoggerModule,

    // Features
    AuthModule,
    ProvidersModule,
    IngestionModule,
    OrdersModule,
    HealthModule,
    MetricsModule,
  ],
})
export class AppModule {}
