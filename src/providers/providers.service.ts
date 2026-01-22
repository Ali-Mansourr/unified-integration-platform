import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { LoggerService } from '../common/logger/logger.service';
import { ProviderRegistry } from './providers.registry';
import { Provider, ProviderStatus } from '@prisma/client';

@Injectable()
export class ProvidersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
    private readonly registry: ProviderRegistry,
  ) {}

  /**
   * Get all providers with their status
   */
  async findAll(): Promise<Provider[]> {
    return this.prisma.provider.findMany({
      orderBy: { name: 'asc' },
    });
  }

  /**
   * Get a provider by ID
   */
  async findById(id: string): Promise<Provider> {
    const provider = await this.prisma.provider.findUnique({
      where: { id },
    });

    if (!provider) {
      throw new NotFoundException(`Provider with ID ${id} not found`);
    }

    return provider;
  }

  /**
   * Get a provider by code
   */
  async findByCode(code: string): Promise<Provider> {
    const provider = await this.prisma.provider.findUnique({
      where: { code },
    });

    if (!provider) {
      throw new NotFoundException(`Provider with code ${code} not found`);
    }

    return provider;
  }

  /**
   * Update provider status
   */
  async updateStatus(id: string, status: ProviderStatus): Promise<Provider> {
    const provider = await this.findById(id);

    return this.prisma.provider.update({
      where: { id },
      data: { status },
    });
  }

  /**
   * Update provider configuration
   */
  async updateConfig(id: string, config: Record<string, any>): Promise<Provider> {
    const provider = await this.findById(id);

    return this.prisma.provider.update({
      where: { id },
      data: { config },
    });
  }

  /**
   * Check health of a specific provider
   */
  async checkHealth(id: string): Promise<{
    provider: Provider;
    health: {
      isHealthy: boolean;
      latency?: number;
      details?: Record<string, any>;
    };
  }> {
    const dbProvider = await this.findById(id);
    const providerInstance = this.registry.getProvider(dbProvider.code);

    if (!providerInstance) {
      return {
        provider: dbProvider,
        health: {
          isHealthy: false,
          details: { error: 'Provider instance not found in registry' },
        },
      };
    }

    const healthStatus = await providerInstance.checkHealth();

    // Update provider health in database
    await this.prisma.provider.update({
      where: { id },
      data: {
        ...(healthStatus.isHealthy
          ? {
              lastSuccessAt: new Date(),
              consecutiveFailures: 0,
            }
          : {
              lastFailureAt: new Date(),
              consecutiveFailures: { increment: 1 },
            }),
      },
    });

    // Record health snapshot
    await this.recordHealthSnapshot(id, healthStatus);

    return {
      provider: await this.findById(id),
      health: {
        isHealthy: healthStatus.isHealthy,
        latency: healthStatus.latency,
        details: healthStatus.details,
      },
    };
  }

  /**
   * Check health of all providers
   */
  async checkAllHealth(): Promise<
    Array<{
      provider: Provider;
      health: {
        isHealthy: boolean;
        latency?: number;
        details?: Record<string, any>;
      };
    }>
  > {
    const providers = await this.findAll();
    const results = await Promise.all(
      providers.map((p) => this.checkHealth(p.id)),
    );
    return results;
  }

  /**
   * Get provider statistics
   */
  async getProviderStats(id: string): Promise<{
    provider: Provider;
    stats: {
      totalIngestionRuns: number;
      successfulRuns: number;
      failedRuns: number;
      totalRecordsProcessed: number;
      averageResponseTime: number | null;
      last24Hours: {
        runs: number;
        successes: number;
        failures: number;
      };
    };
  }> {
    const provider = await this.findById(id);
    const oneDayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const [totalStats, last24HourStats, healthSnapshots] = await Promise.all([
      this.prisma.ingestionRun.aggregate({
        where: { providerId: id },
        _count: { _all: true },
        _sum: { recordsProcessed: true },
      }),
      this.prisma.ingestionRun.groupBy({
        by: ['status'],
        where: {
          providerId: id,
          startedAt: { gte: oneDayAgo },
        },
        _count: { _all: true },
      }),
      this.prisma.providerHealthSnapshot.aggregate({
        where: {
          providerId: id,
          periodStart: { gte: oneDayAgo },
        },
        _avg: { avgResponseTime: true },
      }),
    ]);

    const successStatuses = ['COMPLETED', 'PARTIALLY_COMPLETED'];
    const failedStatuses = ['FAILED'];

    const last24Hours = {
      runs: last24HourStats.reduce((sum, s) => sum + s._count._all, 0),
      successes: last24HourStats
        .filter((s) => successStatuses.includes(s.status))
        .reduce((sum, s) => sum + s._count._all, 0),
      failures: last24HourStats
        .filter((s) => failedStatuses.includes(s.status))
        .reduce((sum, s) => sum + s._count._all, 0),
    };

    // Get total success/failure counts from all time
    const allTimeStats = await this.prisma.ingestionRun.groupBy({
      by: ['status'],
      where: { providerId: id },
      _count: { _all: true },
    });

    return {
      provider,
      stats: {
        totalIngestionRuns: totalStats._count._all,
        successfulRuns: allTimeStats
          .filter((s) => successStatuses.includes(s.status))
          .reduce((sum, s) => sum + s._count._all, 0),
        failedRuns: allTimeStats
          .filter((s) => failedStatuses.includes(s.status))
          .reduce((sum, s) => sum + s._count._all, 0),
        totalRecordsProcessed: totalStats._sum.recordsProcessed || 0,
        averageResponseTime: healthSnapshots._avg.avgResponseTime,
        last24Hours,
      },
    };
  }

  /**
   * Calculate and update health score
   */
  async updateHealthScore(id: string): Promise<number> {
    const oneWeekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const recentRuns = await this.prisma.ingestionRun.findMany({
      where: {
        providerId: id,
        startedAt: { gte: oneWeekAgo },
      },
      select: { status: true },
    });

    if (recentRuns.length === 0) {
      return 100; // No data, assume healthy
    }

    const successStatuses = ['COMPLETED', 'PARTIALLY_COMPLETED'];
    const successCount = recentRuns.filter((r) =>
      successStatuses.includes(r.status),
    ).length;

    const healthScore = Math.round((successCount / recentRuns.length) * 100);

    await this.prisma.provider.update({
      where: { id },
      data: { healthScore },
    });

    return healthScore;
  }

  /**
   * Record a health snapshot
   */
  private async recordHealthSnapshot(
    providerId: string,
    health: {
      isHealthy: boolean;
      latency?: number;
    },
  ): Promise<void> {
    const now = new Date();
    const periodStart = new Date(now.getTime() - 60 * 60 * 1000); // 1 hour ago

    // Get recent ingestion stats for this period
    const recentRuns = await this.prisma.ingestionRun.findMany({
      where: {
        providerId,
        startedAt: { gte: periodStart },
      },
      select: { status: true },
    });

    const successStatuses = ['COMPLETED', 'PARTIALLY_COMPLETED'];
    const successCount = recentRuns.filter((r) =>
      successStatuses.includes(r.status),
    ).length;
    const failureCount = recentRuns.length - successCount;
    const successRate =
      recentRuns.length > 0 ? (successCount / recentRuns.length) * 100 : 100;

    await this.prisma.providerHealthSnapshot.create({
      data: {
        providerId,
        healthScore: health.isHealthy ? successRate : 0,
        successRate,
        avgResponseTime: health.latency || null,
        totalRequests: recentRuns.length,
        successCount,
        failureCount,
        periodStart,
        periodEnd: now,
      },
    });
  }
}
