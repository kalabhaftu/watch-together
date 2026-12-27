import { BadRequestException, Controller, Get, Param, Query, Req } from '@nestjs/common';
import { readYouTubeSearchQuery } from '../../../../packages/contracts/youtube-search.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { DatabaseService } from '../database/database.service.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';
import { normalizeRoomId } from './playback-validation.js';
import { YouTubeSearchService } from './youtube-search.service.js';

@Controller('rooms')
export class YouTubeSearchController {
  constructor(
    private readonly auth: AuthService,
    private readonly database: DatabaseService,
    private readonly search: YouTubeSearchService,
  ) {}

  @Get(':id/queue/youtube-search')
  async find(@Param('id') id: string, @Query('q') rawQuery: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const roomId = normalizeRoomId(id);
    const query = readYouTubeSearchQuery(rawQuery);
    if (!query) throw new BadRequestException('Enter a search query from 2 to 100 characters.');
    await this.assertOwner(roomId, user.id);
    const results = await this.search.search(query, user.id);
    await this.assertOwner(roomId, user.id);
    return results;
  }

  @Get(':id/queue/youtube-feed')
  async feed(@Param('id') id: string, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const roomId = normalizeRoomId(id);
    await this.assertOwner(roomId, user.id);
    const results = await this.search.feed();
    await this.assertOwner(roomId, user.id);
    return results;
  }

  private async assertOwner(roomId: string, userId: string) {
    await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      assertPlaybackOwner(room, userId);
    });
  }
}
