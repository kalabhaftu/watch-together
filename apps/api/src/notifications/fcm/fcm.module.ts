import { Module } from '@nestjs/common';
import { AuthModule } from '../../auth/auth.module.js';
import { FcmConfigService } from './fcm-config.service.js';
import { FcmDeviceController } from './fcm-device.controller.js';
import { FcmDeviceService } from './fcm-device.service.js';
import { FcmOAuthService } from './fcm-oauth.service.js';
import { FcmOutboxService } from './fcm-outbox.service.js';
import { FcmTransportService } from './fcm-transport.service.js';

@Module({
  imports: [AuthModule],
  controllers: [FcmDeviceController],
  providers: [FcmConfigService, FcmDeviceService, FcmOAuthService, FcmTransportService, FcmOutboxService],
})
export class FcmModule {}
