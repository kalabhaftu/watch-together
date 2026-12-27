import { Global, Module } from '@nestjs/common';
import { HttpMetricsService } from './http-metrics.service.js';
import { HttpMetricsClusterService } from './http-metrics-cluster.service.js';

@Global()
@Module({
  providers: [HttpMetricsService, HttpMetricsClusterService],
  exports: [HttpMetricsService, HttpMetricsClusterService],
})
export class ObservabilityModule {}
