import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminAccessService } from './admin-access.service.js';
import { AdminReportEscalationController } from './admin-report-escalation.controller.js';
import { AdminReportEscalationService } from './admin-report-escalation.service.js';
import { AdminOverviewController } from './admin-overview.controller.js';
import { AdminOverviewService } from './admin-overview.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AdminOverviewController, AdminReportEscalationController],
  providers: [AdminOverviewService, AdminAccessService, AdminReportEscalationService],
})
export class AdminModule {}
