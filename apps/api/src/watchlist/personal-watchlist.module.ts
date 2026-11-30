import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { PersonalWatchlistController } from './personal-watchlist.controller.js';
import { PersonalWatchlistService } from './personal-watchlist.service.js';

@Module({
  imports: [AuthModule],
  controllers: [PersonalWatchlistController],
  providers: [PersonalWatchlistService],
})
export class PersonalWatchlistModule {}
