import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';
import { LoggerService } from '../common/logger/logger.service';

interface MetricSummary {
  name: string;
  value: number;
  unit?: string;
  labels?: Record<string, string>;
}

interface DashboardMetrics {
  overview: {
    totalProviders: number;
    activeProviders: number;
    totalOrders: number;
    totalIngestionRuns: number;
    successRate: number;
  };
  ingestion: {
    last24Hours: {
      runs: number;
      recordsProcessed: number;
      failures: number;
    };
    byProvider: Array<{
      providerCode: string;
      providerName: string;
      runs: number;
      successRate: number;
      avgResponseTime: number | null;
    }>;
  };
  errors: {
    total: number;
    unresolved: number;
    byType: Record<string, number>;
    recent: Array<{
      id: string;
      type: string;
      message: string;
      providerCode: string;
      createdAt: Date;
    }>;
  };
  trends: {
    dailyIngestionCounts: Array<{
      date: string;
      count: number;
      success: number;
      failed: number;
    }>;
    dailyOrderCounts: Array<{
      date: string;
      count: number;
      revenue: number;
    }>;
  };
}

@Injectable()
export class MetricsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly logger: LoggerService,
  ) {}

  /**
   * Get comprehensive dashboard metrics
   */
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      overview,
      last24HoursIngestion,
      ingestionByProvider,
      errorStats,
      recentErrors,
      dailyIngestion,
      dailyOrders,
    ] = await Promise.all([
      this.getOverviewMetrics(),
      this.getLast24HoursIngestion(oneDayAgo),
      this.getIngestionByProvider(oneDayAgo),
      this.getErrorStats(),
      this.getRecentErrors(10),
      this.getDailyIngestionTrend(sevenDaysAgo),
      this.getDailyOrderTrend(sevenDaysAgo),
    ]);

    return {
      overview,
      ingestion: {
        last24Hours: last24HoursIngestion,
        byProvider: ingestionByProvider,
      },
      errors: {
        total: errorStats.total,
        unresolved: errorStats.unresolved,
        byType: errorStats.byType,
        recent: recentErrors,
      },
      trends: {
        dailyIngestionCounts: dailyIngestion,
        dailyOrderCounts: dailyOrders,
      },
    };
  }

  /**
   * Get overview metrics
   */
  private async getOverviewMetrics() {
    const [providers, orders, ingestionRuns] = await Promise.all([
      this.prisma.provider.findMany({
        select: { status: true },
      }),
      this.prisma.order.count(),
      this.prisma.ingestionRun.aggregate({
        _count: { _all: true },
      }),
    ]);

    const successfulRuns = await this.prisma.ingestionRun.count({
      where: {
        status: { in: ['COMPLETED', 'PARTIALLY_COMPLETED'] },
      },
    });

    const totalRuns = ingestionRuns._count._all;
    const successRate = totalRuns > 0 ? (successfulRuns / totalRuns) * 100 : 100;

    return {
      totalProviders: providers.length,
      activeProviders: providers.filter((p) => p.status === 'ACTIVE').length,
      totalOrders: orders,
      totalIngestionRuns: totalRuns,
      successRate: Math.round(successRate * 100) / 100,
    };
  }

  /**
   * Get last 24 hours ingestion stats
   */
  private async getLast24HoursIngestion(since: Date) {
    const runs = await this.prisma.ingestionRun.findMany({
      where: { startedAt: { gte: since } },
      select: {
        status: true,
        recordsProcessed: true,
      },
    });

    return {
      runs: runs.length,
      recordsProcessed: runs.reduce((sum, r) => sum + r.recordsProcessed, 0),
      failures: runs.filter((r) => r.status === 'FAILED').length,
    };
  }

  /**
   * Get ingestion stats by provider
   */
  private async getIngestionByProvider(since: Date) {
    const providers = await this.prisma.provider.findMany({
      select: {
        code: true,
        name: true,
        ingestionRuns: {
          where: { startedAt: { gte: since } },
          select: {
            status: true,
          },
        },
        healthHistory: {
          where: { periodStart: { gte: since } },
          select: {
            avgResponseTime: true,
          },
          orderBy: { periodStart: 'desc' },
          take: 10,
        },
      },
    });

    return providers.map((p) => {
      const runs = p.ingestionRuns.length;
      const successful = p.ingestionRuns.filter(
        (r) => r.status === 'COMPLETED' || r.status === 'PARTIALLY_COMPLETED',
      ).length;

      const avgResponseTimes = p.healthHistory
        .filter((h) => h.avgResponseTime !== null)
        .map((h) => h.avgResponseTime!);

      return {
        providerCode: p.code,
        providerName: p.name,
        runs,
        successRate: runs > 0 ? Math.round((successful / runs) * 100) : 100,
        avgResponseTime:
          avgResponseTimes.length > 0
            ? Math.round(
                avgResponseTimes.reduce((a, b) => a + b, 0) / avgResponseTimes.length,
              )
            : null,
      };
    });
  }

  /**
   * Get error statistics
   */
  private async getErrorStats() {
    const [total, unresolved, byType] = await Promise.all([
      this.prisma.ingestionError.count(),
      this.prisma.ingestionError.count({ where: { resolved: false } }),
      this.prisma.ingestionError.groupBy({
        by: ['type'],
        _count: { _all: true },
      }),
    ]);

    const byTypeMap: Record<string, number> = {};
    byType.forEach((item) => {
      byTypeMap[item.type] = item._count._all;
    });

    return { total, unresolved, byType: byTypeMap };
  }

  /**
   * Get recent errors
   */
  private async getRecentErrors(limit: number) {
    const errors = await this.prisma.ingestionError.findMany({
      where: { resolved: false },
      select: {
        id: true,
        type: true,
        message: true,
        createdAt: true,
        ingestionRun: {
          select: {
            provider: {
              select: { code: true },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    return errors.map((e) => ({
      id: e.id,
      type: e.type,
      message: e.message,
      providerCode: e.ingestionRun.provider.code,
      createdAt: e.createdAt,
    }));
  }

  /**
   * Get daily ingestion trend
   */
  private async getDailyIngestionTrend(since: Date) {
    // Get all runs since the date
    const runs = await this.prisma.ingestionRun.findMany({
      where: { startedAt: { gte: since } },
      select: {
        startedAt: true,
        status: true,
      },
    });

    // Group by date
    const byDate: Record<
      string,
      { count: number; success: number; failed: number }
    > = {};

    runs.forEach((run) => {
      const date = run.startedAt.toISOString().split('T')[0];
      if (!byDate[date]) {
        byDate[date] = { count: 0, success: 0, failed: 0 };
      }
      byDate[date].count++;
      if (run.status === 'COMPLETED' || run.status === 'PARTIALLY_COMPLETED') {
        byDate[date].success++;
      } else if (run.status === 'FAILED') {
        byDate[date].failed++;
      }
    });

    return Object.entries(byDate)
      .map(([date, data]) => ({
        date,
        ...data,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Get daily order trend
   */
  private async getDailyOrderTrend(since: Date) {
    const orders = await this.prisma.order.findMany({
      where: { orderedAt: { gte: since } },
      select: {
        orderedAt: true,
        totalAmount: true,
      },
    });

    const byDate: Record<string, { count: number; revenue: number }> = {};

    orders.forEach((order) => {
      const date = order.orderedAt.toISOString().split('T')[0];
      if (!byDate[date]) {
        byDate[date] = { count: 0, revenue: 0 };
      }
      byDate[date].count++;
      byDate[date].revenue += order.totalAmount.toNumber();
    });

    return Object.entries(byDate)
      .map(([date, data]) => ({
        date,
        count: data.count,
        revenue: Math.round(data.revenue * 100) / 100,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Record a custom metric
   */
  async recordMetric(
    name: string,
    value: number,
    labels?: Record<string, string>,
  ): Promise<void> {
    await this.prisma.systemMetric.create({
      data: {
        name,
        value,
        labels: labels || {},
      },
    });

    this.logger.logMetric(name, value, labels);
  }

  /**
   * Get metrics for a specific name
   */
  async getMetricHistory(
    name: string,
    since?: Date,
    limit?: number,
  ): Promise<MetricSummary[]> {
    const metrics = await this.prisma.systemMetric.findMany({
      where: {
        name,
        ...(since && { recordedAt: { gte: since } }),
      },
      orderBy: { recordedAt: 'desc' },
      take: limit || 100,
    });

    return metrics.map((m) => ({
      name: m.name,
      value: m.value,
      labels: m.labels as Record<string, string>,
    }));
  }
}
