import { Global, Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ErrorEventLogger } from './error-event-logger.js';
import { HttpErrorFilter } from './http-error.filter.js';
import { HttpMetricsService } from './http-metrics.service.js';
import { HttpMetricsClusterService } from './http-metrics-cluster.service.js';

@Global()
@Module({
  providers: [HttpMetricsService, HttpMetricsClusterService, ErrorEventLogger, { provide: APP_FILTER, useClass: HttpErrorFilter }],
  exports: [HttpMetricsService, HttpMetricsClusterService],
})
export class ObservabilityModule {}
