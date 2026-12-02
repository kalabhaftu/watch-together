import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { NotificationPushController } from './notification-push.controller.js';
import { NotificationPushDeliveryService } from './notification-push-delivery.service.js';
import { NotificationPushConfigService } from './notification-push-config.js';
import { NotificationPushSenderService } from './notification-push-sender.service.js';
import { NotificationPushSubscriptionsService } from './notification-push-subscriptions.service.js';

@Module({
  imports: [AuthModule],
  controllers: [NotificationPushController],
  providers: [
    NotificationPushConfigService,
    NotificationPushSubscriptionsService,
    NotificationPushSenderService,
    NotificationPushDeliveryService,
  ],
  exports: [NotificationPushConfigService],
})
export class NotificationPushModule {}
