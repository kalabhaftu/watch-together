import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationEventPreferenceService } from './notification-event-preference.service.js';
import { NotificationsService } from './notifications.service.js';
import { NotificationPushModule } from './notification-push.module.js';
import { FcmModule } from './fcm/fcm.module.js';

@Module({
  imports: [AuthModule, NotificationPushModule, FcmModule],
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationEventPreferenceService],
})
export class NotificationsModule {}
