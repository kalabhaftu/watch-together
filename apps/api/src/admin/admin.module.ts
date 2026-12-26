import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SharedBrowserModule } from '../shared-browser/shared-browser.module.js';
import { AdminBrowserTerminationsController } from './admin-browser-terminations.controller.js';
import { AdminBrowserTerminationsService } from './admin-browser-terminations.service.js';
import { AdminAccessService } from './admin-access.service.js';
import { AdminReportEscalationController } from './admin-report-escalation.controller.js';
import { AdminReportEscalationService } from './admin-report-escalation.service.js';
import { AdminOverviewController } from './admin-overview.controller.js';
import { AdminOverviewService } from './admin-overview.service.js';

@Module({
  imports: [AuthModule, SharedBrowserModule],
  controllers: [AdminOverviewController, AdminReportEscalationController, AdminBrowserTerminationsController],
  providers: [AdminOverviewService, AdminAccessService, AdminReportEscalationService, AdminBrowserTerminationsService],
})
export class AdminModule {}
