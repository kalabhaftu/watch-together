import { OpenApiModule } from './openapi/openapi.module.js';
import {
  Controller,
  Get,
  Module,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { DatabaseService } from './database/database.service.js';
import { AuthModule } from './auth/auth.module.js';
import { AuthRateLimiter } from './auth/rate-limiter.js';
import { RoomsModule } from './rooms/rooms.module.js';
import { SocialModule } from './social/social.module.js';
import { PersonalWatchlistModule } from './watchlist/personal-watchlist.module.js';
import { WatchHistoryModule } from './media/watch-history.module.js';
import { DiscoveryModule } from './discovery/discovery.module.js';
import { SubtitleSearchModule } from './subtitle-search/subtitle-search.module.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { AccountDeletionModule } from './account-deletion/account-deletion.module.js';
import { MediaLibraryModule } from './media-library/media-library.module.js';
import { ProfilePhotosModule } from './profile-photos/profile-photos.module.js';
import { MessageAttachmentsModule } from './message-attachments/message-attachments.module.js';
import { ScreeningsModule } from './screenings/screenings.module.js';
import { RoomMessageReportReviewModule } from './rooms/room-message-report-review.module.js';
import { AdminModule } from './admin/admin.module.js';
import { ObservabilityModule } from './observability/observability.module.js';

@Controller('health')
class HealthController {
  constructor(private readonly database: DatabaseService, private readonly rateLimiter: AuthRateLimiter) {}

  // Liveness only: this does not assert database or other dependency readiness.
  @Get('live')
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get('ready')
  async ready(): Promise<{ status: 'ok' }> {
    const dependencies = await Promise.all([this.database.isReady(), this.rateLimiter.isReady()]);
    if (dependencies.some((ready) => !ready)) {
      throw new ServiceUnavailableException({ status: 'unavailable' });
    }
    return { status: 'ok' };
  }
}

@Module({
  imports: [
    DatabaseModule,
    OpenApiModule,
    ObservabilityModule,
    AuthModule,
    AdminModule,
    RoomsModule,
    RoomMessageReportReviewModule,
    ScreeningsModule,
    SocialModule,
    PersonalWatchlistModule,
    WatchHistoryModule,
    DiscoveryModule,
    SubtitleSearchModule,
    NotificationsModule,
    AccountDeletionModule,
    MediaLibraryModule,
    ProfilePhotosModule,
    MessageAttachmentsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
