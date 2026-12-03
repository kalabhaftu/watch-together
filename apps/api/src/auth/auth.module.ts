import { Module } from '@nestjs/common';
import { AccountController } from './account.controller.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AccountRegistrationService } from './account-registration.service.js';
import { AccountSettingsService } from './account-settings.service.js';
import { EmailDeliveryService } from './email-delivery.service.js';
import { AuthRateLimiter } from './rate-limiter.js';
import { PasswordResetService } from './password-reset.service.js';
import { EmailOutboxService } from './email-outbox.service.js';
import { AccountSessionsController } from './account-sessions.controller.js';
import { AccountSessionsService } from './account-sessions.service.js';

@Module({
  controllers: [AuthController, AccountController, AccountSessionsController],
  providers: [
    AuthService,
    AccountRegistrationService,
    AuthRateLimiter,
    AccountSettingsService,
    EmailDeliveryService,
    EmailOutboxService,
    PasswordResetService,
    AccountSessionsService,
  ],
  exports: [AuthService, AuthRateLimiter],
})
export class AuthModule {}
