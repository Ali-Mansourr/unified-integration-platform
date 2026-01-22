import { Injectable, LoggerService as NestLoggerService } from '@nestjs/common';
import pino from 'pino';

@Injectable()
export class LoggerService implements NestLoggerService {
  private readonly logger: pino.Logger;

  constructor() {
    const isDevelopment = process.env.NODE_ENV !== 'production';

    this.logger = pino({
      level: process.env.LOG_LEVEL || 'debug',
      transport: isDevelopment
        ? {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'SYS:standard',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
      formatters: {
        level: (label) => ({ level: label }),
      },
      base: {
        service: 'unified-integration-platform',
        env: process.env.NODE_ENV || 'development',
      },
    });
  }

  log(message: string, context?: string) {
    this.logger.info({ context }, message);
  }

  error(message: string, trace?: string, context?: string) {
    this.logger.error({ context, trace }, message);
  }

  warn(message: string, context?: string) {
    this.logger.warn({ context }, message);
  }

  debug(message: string, context?: string) {
    this.logger.debug({ context }, message);
  }

  verbose(message: string, context?: string) {
    this.logger.trace({ context }, message);
  }

  /**
   * Structured logging for ingestion events
   */
  logIngestion(event: string, data: Record<string, any>) {
    this.logger.info(
      {
        type: 'ingestion',
        event,
        ...data,
      },
      `Ingestion: ${event}`,
    );
  }

  /**
   * Structured logging for provider events
   */
  logProvider(event: string, providerId: string, data?: Record<string, any>) {
    this.logger.info(
      {
        type: 'provider',
        event,
        providerId,
        ...data,
      },
      `Provider [${providerId}]: ${event}`,
    );
  }

  /**
   * Structured logging for errors with full context
   */
  logError(
    error: Error,
    context: {
      operation: string;
      providerId?: string;
      ingestionRunId?: string;
      metadata?: Record<string, any>;
    },
  ) {
    this.logger.error(
      {
        type: 'error',
        error: {
          name: error.name,
          message: error.message,
          stack: error.stack,
        },
        ...context,
      },
      `Error in ${context.operation}: ${error.message}`,
    );
  }

  /**
   * Structured logging for metrics
   */
  logMetric(name: string, value: number, labels?: Record<string, string>) {
    this.logger.info(
      {
        type: 'metric',
        name,
        value,
        labels,
      },
      `Metric: ${name}=${value}`,
    );
  }

  /**
   * Get the underlying pino logger for advanced use cases
   */
  getLogger(): pino.Logger {
    return this.logger;
  }
}
