import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiQuery,
} from '@nestjs/swagger';
import { MetricsService } from './metrics.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@ApiTags('metrics')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('metrics')
export class MetricsController {
  constructor(private readonly metricsService: MetricsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get comprehensive dashboard metrics' })
  @ApiResponse({ status: 200, description: 'Dashboard metrics' })
  async getDashboardMetrics() {
    const metrics = await this.metricsService.getDashboardMetrics();

    return {
      success: true,
      data: metrics,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('history')
  @ApiOperation({ summary: 'Get metric history' })
  @ApiQuery({ name: 'name', description: 'Metric name' })
  @ApiQuery({ name: 'since', required: false, description: 'Start date (ISO)' })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  @ApiResponse({ status: 200, description: 'Metric history' })
  async getMetricHistory(
    @Query('name') name: string,
    @Query('since') since?: string,
    @Query('limit') limit?: number,
  ) {
    const history = await this.metricsService.getMetricHistory(
      name,
      since ? new Date(since) : undefined,
      limit,
    );

    return {
      success: true,
      data: history,
    };
  }
}
