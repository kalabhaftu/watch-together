import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DatabaseModule } from '../database/database.module.js';
import { RoomMessageReportReviewController } from './room-message-report-review.controller.js';
import { RoomMessageReportReviewService } from './room-message-report-review.service.js';

@Module({
  imports: [AuthModule, DatabaseModule],
  controllers: [RoomMessageReportReviewController],
  providers: [RoomMessageReportReviewService],
})
export class RoomMessageReportReviewModule {}
