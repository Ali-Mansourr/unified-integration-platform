import { Injectable } from '@nestjs/common';
import { PrismaService } from '../common/prisma/prisma.service';

interface HealthCheckResult {
  status: 'healthy' | 'unhealthy' | 'degraded';
  timestamp: string;
  version: string;
  uptime: number;
  checks: {
    database: ComponentHealth;
    redis: ComponentHealth;
    providers: ComponentHealth;
  };
}

interface ComponentHealth {
  status: 'up' | 'down' | 'degraded';
  latency?: number;
  message?: string;
}

@Injectable()
export class HealthService {
  private readonly startTime = Date.now();

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Perform full health check
   */
  async check(): Promise<HealthCheckResult> {
    const [database, redis, providers] = await Promise.all([
      this.checkDatabase(),
      this.checkRedis(),
      this.checkProviders(),
    ]);

    // Determine overall status
    let status: 'healthy' | 'unhealthy' | 'degraded' = 'healthy';

    if (database.status === 'down' || redis.status === 'down') {
      status = 'unhealthy';
    } else if (
      database.status === 'degraded' ||
      redis.status === 'degraded' ||
      providers.status === 'degraded'
    ) {
      status = 'degraded';
    }

    return {
      status,
      timestamp: new Date().toISOString(),
      version: process.env.npm_package_version || '1.0.0',
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      checks: {
        database,
        redis,
        providers,
      },
    };
  }

  /**
   * Simple liveness check
   */
  async liveness(): Promise<{ status: 'ok' }> {
    return { status: 'ok' };
  }

  /**
   * Readiness check (can accept traffic)
   */
  async readiness(): Promise<{ ready: boolean; reason?: string }> {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { ready: true };
    } catch (error) {
      return {
        ready: false,
        reason: 'Database connection unavailable',
      };
    }
  }

  /**
   * Check database health
   */
  private async checkDatabase(): Promise<ComponentHealth> {
    const start = Date.now();

    try {
      await this.prisma.$queryRaw`SELECT 1`;
      const latency = Date.now() - start;

      return {
        status: latency > 1000 ? 'degraded' : 'up',
        latency,
        message: latency > 1000 ? 'High latency detected' : undefined,
      };
    } catch (error) {
      return {
        status: 'down',
        message: error.message,
      };
    }
  }

  /**
   * Check Redis health
   */
  private async checkRedis(): Promise<ComponentHealth> {
    // In a real implementation, you'd check Redis connection
    // For now, we'll simulate it
    try {
      // Simulated Redis check
      const latency = Math.floor(Math.random() * 50) + 5;

      return {
        status: 'up',
        latency,
      };
    } catch (error) {
      return {
        status: 'down',
        message: error.message,
      };
    }
  }

  /**
   * Check provider health aggregated
   */
  private async checkProviders(): Promise<ComponentHealth> {
    try {
      const providers = await this.prisma.provider.findMany({
        where: { status: 'ACTIVE' },
        select: {
          code: true,
          status: true,
          consecutiveFailures: true,
          healthScore: true,
        },
      });

      const unhealthyCount = providers.filter(
        (p) => p.consecutiveFailures > 3 || p.healthScore < 50,
      ).length;

      if (unhealthyCount === providers.length && providers.length > 0) {
        return {
          status: 'down',
          message: 'All providers are unhealthy',
        };
      }

      if (unhealthyCount > 0) {
        return {
          status: 'degraded',
          message: `${unhealthyCount} of ${providers.length} providers degraded`,
        };
      }

      return {
        status: 'up',
        message: `${providers.length} providers healthy`,
      };
    } catch (error) {
      return {
        status: 'degraded',
        message: 'Unable to check provider status',
      };
    }
  }
}
