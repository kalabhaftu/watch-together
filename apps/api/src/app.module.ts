import { Controller, Get, Module } from '@nestjs/common';

@Controller('health')
class HealthController {
  // Liveness only: this does not assert database or other dependency readiness.
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }
}

@Module({ controllers: [HealthController] })
export class AppModule {}
