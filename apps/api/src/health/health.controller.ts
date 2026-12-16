import { Controller, Get, Res } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { Response } from 'express';
import { ServiceHealth } from '@platform/types';
import { HealthService, type ReadinessHealthResponse } from './health.service.js';

@ApiTags('System & Health')
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'API process liveness probe' })
  @ApiResponse({
    status: 200,
    description: 'Service process is alive and responsive',
  })
  check(): ServiceHealth {
    return this.healthService.getHealth();
  }

  @Get('live')
  @ApiOperation({ summary: 'API process liveness probe alias' })
  @ApiResponse({
    status: 200,
    description: 'Service process is alive and responsive',
  })
  checkLive(): ServiceHealth {
    return this.healthService.getHealth();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Dependency-aware API readiness probe' })
  @ApiResponse({
    status: 200,
    description: 'Service and required dependencies are ready for traffic',
  })
  @ApiResponse({
    status: 503,
    description: 'One or more required dependencies are unavailable',
  })
  async checkReady(@Res({ passthrough: true }) res?: Response): Promise<ReadinessHealthResponse> {
    const result = await this.healthService.getReadiness();
    if (res) {
      res.status(result.httpStatus);
    }
    return result.body;
  }
}
