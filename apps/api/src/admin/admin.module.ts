import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminOverviewController } from './admin-overview.controller.js';
import { AdminOverviewService } from './admin-overview.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AdminOverviewController],
  providers: [AdminOverviewService],
})
export class AdminModule {}
