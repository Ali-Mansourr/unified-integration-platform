import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsObject, IsOptional } from 'class-validator';
import { ProviderStatus } from '@prisma/client';

export class UpdateProviderStatusDto {
  @ApiProperty({
    enum: ['ACTIVE', 'INACTIVE', 'DEGRADED', 'FAILED'],
    description: 'New provider status',
    example: 'ACTIVE',
  })
  @IsEnum(['ACTIVE', 'INACTIVE', 'DEGRADED', 'FAILED'])
  status: ProviderStatus;
}

export class UpdateProviderConfigDto {
  @ApiProperty({
    description: 'Provider configuration object',
    example: { pollingIntervalMs: 60000, apiKey: 'new-key' },
  })
  @IsObject()
  config: Record<string, any>;
}

export class ProviderResponseDto {
  @ApiProperty({ example: 'uuid-here' })
  id: string;

  @ApiProperty({ example: 'shopify' })
  code: string;

  @ApiProperty({ example: 'Shopify' })
  name: string;

  @ApiProperty({ enum: ['POLLING', 'WEBHOOK'] })
  type: string;

  @ApiProperty({ enum: ['ACTIVE', 'INACTIVE', 'DEGRADED', 'FAILED'] })
  status: string;

  @ApiProperty({ example: 95.5 })
  healthScore: number;

  @ApiProperty({ example: '2024-01-15T10:30:00Z', nullable: true })
  lastSuccessAt: string | null;

  @ApiProperty({ example: '2024-01-14T08:20:00Z', nullable: true })
  lastFailureAt: string | null;

  @ApiProperty({ example: 0 })
  consecutiveFailures: number;
}

export class ProviderHealthResponseDto {
  @ApiProperty()
  provider: ProviderResponseDto;

  @ApiProperty({
    example: {
      isHealthy: true,
      latency: 150,
      details: { apiVersion: '2024-01' },
    },
  })
  health: {
    isHealthy: boolean;
    latency?: number;
    details?: Record<string, any>;
  };
}

export class ProviderStatsResponseDto {
  @ApiProperty()
  provider: ProviderResponseDto;

  @ApiProperty({
    example: {
      totalIngestionRuns: 150,
      successfulRuns: 145,
      failedRuns: 5,
      totalRecordsProcessed: 5000,
      averageResponseTime: 250,
      last24Hours: {
        runs: 48,
        successes: 47,
        failures: 1,
      },
    },
  })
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
}
