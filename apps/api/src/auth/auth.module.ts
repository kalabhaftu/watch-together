import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthRateLimiter } from './rate-limiter.js';
import { AccountSettingsService } from './account-settings.service.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthRateLimiter, AccountSettingsService],
  exports: [AuthService, AuthRateLimiter],
})
export class AuthModule {}
