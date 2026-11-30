import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AccountSettingsService } from './account-settings.service.js';
import { EmailDeliveryService } from './email-delivery.service.js';
import { AuthRateLimiter } from './rate-limiter.js';
import { PasswordResetService } from './password-reset.service.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthRateLimiter, AccountSettingsService, EmailDeliveryService, PasswordResetService],
  exports: [AuthService, AuthRateLimiter],
})
export class AuthModule {}
