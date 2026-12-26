import { BadRequestException, Controller, Get, Param, Query, Req } from '@nestjs/common';
import { isYouTubePlaylistId, isYouTubePlaylistPageToken } from '../../../../packages/contracts/youtube-playlist.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { DatabaseService } from '../database/database.service.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';
import { normalizeRoomId } from './playback-validation.js';
import { YouTubePlaylistService } from './youtube-playlist.service.js';

@Controller('rooms')
export class YouTubePlaylistController {
  constructor(private readonly auth: AuthService, private readonly database: DatabaseService, private readonly playlists: YouTubePlaylistService) {}

  @Get(':id/queue/youtube-playlist/:playlistId')
  async browse(@Param('id') id: string, @Param('playlistId') playlistId: string, @Query('pageToken') pageToken: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const roomId = normalizeRoomId(id);
    if (!isYouTubePlaylistId(playlistId) || (pageToken !== undefined && !isYouTubePlaylistPageToken(pageToken))) {
      throw new BadRequestException('A valid YouTube playlist and page token are required.');
    }
    await this.assertOwner(roomId, user.id);
    const page = await this.playlists.browse(playlistId, pageToken, user.id);
    await this.assertOwner(roomId, user.id);
    return page;
  }

  private async assertOwner(roomId: string, userId: string) {
    await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      assertPlaybackOwner(room, userId);
    });
  }
}
