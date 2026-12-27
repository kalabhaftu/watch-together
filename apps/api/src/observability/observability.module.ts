import { Global, Module } from '@nestjs/common';
import { HttpMetricsService } from './http-metrics.service.js';

@Global()
@Module({ providers: [HttpMetricsService], exports: [HttpMetricsService] })
export class ObservabilityModule {}
