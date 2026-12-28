import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationEventPreferenceService } from './notification-event-preference.service.js';
import { NotificationsService } from './notifications.service.js';
import { NotificationPushModule } from './notification-push.module.js';
import { FcmModule } from './fcm/fcm.module.js';
import { UnifiedNotificationPreferencesController } from './unified-notification-preferences.controller.js';
import { UnifiedNotificationPreferencesService } from './unified-notification-preferences.service.js';

@Module({
  imports: [AuthModule, NotificationPushModule, FcmModule],
  controllers: [NotificationsController, UnifiedNotificationPreferencesController],
  providers: [NotificationsService, NotificationEventPreferenceService, UnifiedNotificationPreferencesService],
})
export class NotificationsModule {}
