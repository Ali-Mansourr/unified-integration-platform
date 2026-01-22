import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, IsDateString, IsNumber, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';
import { IngestionType, IngestionStatus } from '@prisma/client';

export class TriggerIngestionDto {
  @ApiPropertyOptional({
    enum: ['FULL_SYNC', 'INCREMENTAL'],
    description: 'Type of ingestion to run',
    example: 'INCREMENTAL',
  })
  @IsOptional()
  @IsEnum(['FULL_SYNC', 'INCREMENTAL', 'MANUAL_RETRY'])
  type?: IngestionType;

  @ApiPropertyOptional({
    description: 'Fetch records created after this date',
    example: '2024-01-01T00:00:00Z',
  })
  @IsOptional()
  @IsDateString()
  since?: string;
}

export class IngestionRunQueryDto {
  @ApiPropertyOptional({ description: 'Filter by provider ID' })
  @IsOptional()
  @IsString()
  providerId?: string;

  @ApiPropertyOptional({
    enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'RETRYING'],
    description: 'Filter by status',
  })
  @IsOptional()
  @IsEnum(['PENDING', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'RETRYING'])
  status?: IngestionStatus;

  @ApiPropertyOptional({
    description: 'Maximum number of results',
    default: 50,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(100)
  limit?: number = 50;
}

export class IngestionRunResponseDto {
  @ApiProperty({ example: 'uuid-here' })
  id: string;

  @ApiProperty({ example: 'uuid-here' })
  providerId: string;

  @ApiProperty({ enum: ['FULL_SYNC', 'INCREMENTAL', 'WEBHOOK_EVENT', 'MANUAL_RETRY'] })
  type: string;

  @ApiProperty({ enum: ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'PARTIALLY_COMPLETED', 'FAILED', 'RETRYING'] })
  status: string;

  @ApiProperty({ example: '2024-01-15T10:30:00Z' })
  startedAt: string;

  @ApiProperty({ example: '2024-01-15T10:30:30Z', nullable: true })
  completedAt: string | null;

  @ApiProperty({ example: 50 })
  recordsReceived: number;

  @ApiProperty({ example: 48 })
  recordsProcessed: number;

  @ApiProperty({ example: 2 })
  recordsFailed: number;

  @ApiProperty({ example: 'PROVIDER_ERROR', nullable: true })
  errorType: string | null;

  @ApiProperty({ example: 'Connection timeout', nullable: true })
  errorMessage: string | null;
}

export class QueueStatsDto {
  @ApiProperty({ example: 5 })
  waiting: number;

  @ApiProperty({ example: 1 })
  active: number;

  @ApiProperty({ example: 3 })
  delayed: number;

  @ApiProperty({ example: 2 })
  failed: number;

  @ApiProperty({ example: 100 })
  completed: number;
}
