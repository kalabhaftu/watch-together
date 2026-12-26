import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ScreeningsController } from './screenings.controller.js';
import { ScreeningsService } from './screenings.service.js';
import { ScreeningReminderService } from './screening-reminder.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ScreeningsController],
  providers: [ScreeningsService, ScreeningReminderService],
})
export class ScreeningsModule {}
