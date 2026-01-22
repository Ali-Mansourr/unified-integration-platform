import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  Body,
  UseGuards,
  NotFoundException,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
  ApiQuery,
} from '@nestjs/swagger';
import { IngestionService } from './ingestion.service';
import { PollingScheduler } from './polling.scheduler';
import { RetryProcessor } from './retry.processor';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { TriggerIngestionDto, IngestionRunQueryDto } from './dto/ingestion.dto';
import { TriggerSource, IngestionType } from '@prisma/client';

@ApiTags('ingestion')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('ingestion')
export class IngestionController {
  constructor(
    private readonly ingestionService: IngestionService,
    private readonly pollingScheduler: PollingScheduler,
    private readonly retryProcessor: RetryProcessor,
  ) {}

  @Get('runs')
  @ApiOperation({ summary: 'Get recent ingestion runs' })
  @ApiQuery({ name: 'providerId', required: false })
  @ApiQuery({ name: 'status', required: false })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'List of ingestion runs' })
  async getRecentRuns(@Query() query: IngestionRunQueryDto) {
    const runs = await this.ingestionService.getRecentRuns({
      providerId: query.providerId,
      status: query.status,
      limit: query.limit,
    });

    return {
      success: true,
      data: runs,
    };
  }

  @Get('runs/:id')
  @ApiOperation({ summary: 'Get ingestion run by ID' })
  @ApiParam({ name: 'id', description: 'Ingestion run ID' })
  @ApiResponse({ status: 200, description: 'Ingestion run details' })
  @ApiResponse({ status: 404, description: 'Ingestion run not found' })
  async getIngestionRun(@Param('id') id: string) {
    const run = await this.ingestionService.getIngestionRun(id);

    if (!run) {
      throw new NotFoundException(`Ingestion run ${id} not found`);
    }

    return {
      success: true,
      data: run,
    };
  }

  @Post('trigger/:providerCode')
  @ApiOperation({ summary: 'Manually trigger ingestion for a provider' })
  @ApiParam({ name: 'providerCode', example: 'shopify' })
  @ApiResponse({ status: 200, description: 'Ingestion triggered successfully' })
  async triggerIngestion(
    @Param('providerCode') providerCode: string,
    @Body() dto: TriggerIngestionDto,
  ) {
    const run = await this.ingestionService.runIngestion(providerCode, {
      type: dto.type || IngestionType.INCREMENTAL,
      triggerSource: TriggerSource.MANUAL,
      since: dto.since ? new Date(dto.since) : undefined,
    });

    return {
      success: true,
      message: 'Ingestion triggered',
      data: run,
    };
  }

  @Post('retry/:ingestionRunId')
  @ApiOperation({ summary: 'Retry a failed ingestion run' })
  @ApiParam({ name: 'ingestionRunId', description: 'Failed ingestion run ID' })
  @ApiResponse({ status: 200, description: 'Retry queued successfully' })
  async retryIngestion(@Param('ingestionRunId') ingestionRunId: string) {
    const run = await this.ingestionService.getIngestionRun(ingestionRunId);

    if (!run) {
      throw new NotFoundException(`Ingestion run ${ingestionRunId} not found`);
    }

    const provider = run as any;
    await this.retryProcessor.queueRetry(
      ingestionRunId,
      provider.provider?.code || 'unknown',
    );

    return {
      success: true,
      message: 'Retry queued',
      data: { ingestionRunId },
    };
  }

  @Get('queue/stats')
  @ApiOperation({ summary: 'Get retry queue statistics' })
  @ApiResponse({ status: 200, description: 'Queue statistics' })
  async getQueueStats() {
    const stats = await this.retryProcessor.getQueueStats();

    return {
      success: true,
      data: stats,
    };
  }

  @Get('queue/pending')
  @ApiOperation({ summary: 'Get pending retry jobs' })
  @ApiResponse({ status: 200, description: 'List of pending retries' })
  async getPendingRetries() {
    const jobs = await this.retryProcessor.getPendingRetries();

    return {
      success: true,
      data: jobs.map((job) => ({
        id: job.id,
        data: job.data,
        attemptsMade: job.attemptsMade,
        timestamp: job.timestamp,
        delay: job.opts.delay,
      })),
    };
  }

  @Post('polling/enable')
  @ApiOperation({ summary: 'Enable automatic polling' })
  async enablePolling() {
    this.pollingScheduler.enablePolling();
    return {
      success: true,
      message: 'Polling enabled',
    };
  }

  @Post('polling/disable')
  @ApiOperation({ summary: 'Disable automatic polling' })
  async disablePolling() {
    this.pollingScheduler.disablePolling();
    return {
      success: true,
      message: 'Polling disabled',
    };
  }

  @Get('polling/status')
  @ApiOperation({ summary: 'Get polling status' })
  async getPollingStatus() {
    return {
      success: true,
      data: {
        enabled: this.pollingScheduler.isEnabled(),
      },
    };
  }
}
