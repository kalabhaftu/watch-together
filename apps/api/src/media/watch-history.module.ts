import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { WatchHistoryController } from './watch-history.controller.js';
import { WatchHistoryService } from './watch-history.service.js';

@Module({
  imports: [AuthModule],
  controllers: [WatchHistoryController],
  providers: [WatchHistoryService],
})
export class WatchHistoryModule {}
