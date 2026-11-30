import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { DatabaseService } from './database/database.service.js';

@Controller('health')
class HealthController {
  constructor(private readonly database: DatabaseService) {}

  // Liveness only: this does not assert database or other dependency readiness.
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<{ status: 'ok' }> {
    if (!(await this.database.isReady())) {
      throw new ServiceUnavailableException({ status: 'unavailable' });
    }
    return { status: 'ok' };
  }
}

@Module({ imports: [DatabaseModule], controllers: [HealthController] })
export class AppModule {}
