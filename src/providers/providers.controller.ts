import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { ProvidersService } from './providers.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UpdateProviderStatusDto, UpdateProviderConfigDto } from './dto/provider.dto';

@ApiTags('providers')
@ApiBearerAuth('JWT-auth')
@UseGuards(JwtAuthGuard)
@Controller('providers')
export class ProvidersController {
  constructor(private readonly providersService: ProvidersService) {}

  @Get()
  @ApiOperation({ summary: 'Get all providers' })
  @ApiResponse({
    status: 200,
    description: 'List of all providers with their status',
  })
  async findAll() {
    const providers = await this.providersService.findAll();
    return {
      success: true,
      data: providers,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a provider by ID' })
  @ApiParam({ name: 'id', description: 'Provider ID' })
  @ApiResponse({ status: 200, description: 'Provider details' })
  @ApiResponse({ status: 404, description: 'Provider not found' })
  async findById(@Param('id') id: string) {
    const provider = await this.providersService.findById(id);
    return {
      success: true,
      data: provider,
    };
  }

  @Get(':id/stats')
  @ApiOperation({ summary: 'Get provider statistics' })
  @ApiParam({ name: 'id', description: 'Provider ID' })
  @ApiResponse({ status: 200, description: 'Provider statistics' })
  async getStats(@Param('id') id: string) {
    const stats = await this.providersService.getProviderStats(id);
    return {
      success: true,
      data: stats,
    };
  }

  @Post(':id/health-check')
  @ApiOperation({ summary: 'Check provider health' })
  @ApiParam({ name: 'id', description: 'Provider ID' })
  @ApiResponse({ status: 200, description: 'Health check result' })
  async checkHealth(@Param('id') id: string) {
    const result = await this.providersService.checkHealth(id);
    return {
      success: true,
      data: result,
    };
  }

  @Post('health-check-all')
  @ApiOperation({ summary: 'Check health of all providers' })
  @ApiResponse({ status: 200, description: 'Health check results for all providers' })
  async checkAllHealth() {
    const results = await this.providersService.checkAllHealth();
    return {
      success: true,
      data: results,
    };
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Update provider status' })
  @ApiParam({ name: 'id', description: 'Provider ID' })
  @ApiResponse({ status: 200, description: 'Provider status updated' })
  async updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateProviderStatusDto,
  ) {
    const provider = await this.providersService.updateStatus(id, dto.status);
    return {
      success: true,
      data: provider,
      message: `Provider status updated to ${dto.status}`,
    };
  }

  @Patch(':id/config')
  @ApiOperation({ summary: 'Update provider configuration' })
  @ApiParam({ name: 'id', description: 'Provider ID' })
  @ApiResponse({ status: 200, description: 'Provider configuration updated' })
  async updateConfig(
    @Param('id') id: string,
    @Body() dto: UpdateProviderConfigDto,
  ) {
    const provider = await this.providersService.updateConfig(id, dto.config);
    return {
      success: true,
      data: provider,
      message: 'Provider configuration updated',
    };
  }
}
