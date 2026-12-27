import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SharedBrowserModule } from '../shared-browser/shared-browser.module.js';
import { MediaProcessingQueueModule } from '../media-processing/media-processing-queue.module.js';
import { AdminBrowserTerminationsController } from './admin-browser-terminations.controller.js';
import { AdminBrowserTerminationsService } from './admin-browser-terminations.service.js';
import { AdminAccessService } from './admin-access.service.js';
import { AdminHttpMetricsController } from './admin-http-metrics.controller.js';
import { AdminAuditController } from './admin-audit.controller.js';
import { AdminAuditService } from './admin-audit.service.js';
import { AdminReportEscalationController } from './admin-report-escalation.controller.js';
import { AdminReportEscalationService } from './admin-report-escalation.service.js';
import { AdminOverviewController } from './admin-overview.controller.js';
import { AdminOverviewService } from './admin-overview.service.js';
import { AdminServiceHealthController } from './admin-service-health.controller.js';
import { AdminServiceHealthService } from './admin-service-health.service.js';
import { AdminStorageLimitController } from './admin-storage-limit.controller.js';
import { AdminStorageLimitService } from './admin-storage-limit.service.js';
import { AdminUsersController } from './admin-users.controller.js';
import { AdminUsersService } from './admin-users.service.js';
import { AdminRoomsController } from './admin-rooms.controller.js';
import { AdminRoomsService } from './admin-rooms.service.js';
import { AdminFeatureFlagsController } from './admin-feature-flags.controller.js';
import { AdminFeatureFlagsService } from './admin-feature-flags.service.js';

@Module({
  imports: [AuthModule, SharedBrowserModule, MediaProcessingQueueModule],
  controllers: [AdminOverviewController, AdminHttpMetricsController, AdminAuditController, AdminReportEscalationController, AdminBrowserTerminationsController, AdminServiceHealthController, AdminStorageLimitController, AdminUsersController, AdminRoomsController, AdminFeatureFlagsController],
  providers: [AdminOverviewService, AdminAccessService, AdminAuditService, AdminReportEscalationService, AdminBrowserTerminationsService, AdminServiceHealthService, AdminStorageLimitService, AdminUsersService, AdminRoomsService, AdminFeatureFlagsService],
})
export class AdminModule {}
