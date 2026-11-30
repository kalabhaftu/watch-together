import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthRateLimiter } from './rate-limiter.js';

@Module({
  controllers: [AuthController],
  providers: [AuthService, AuthRateLimiter],
  exports: [AuthService],
})
export class AuthModule {}
