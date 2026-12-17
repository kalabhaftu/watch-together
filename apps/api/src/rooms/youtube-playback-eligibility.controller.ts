import { Controller, Get, Header, NotFoundException, Param, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { youtubeVideoIdFromUrl, isYouTubeVideoId } from '../../../../packages/contracts/youtube-playback.js';
import { normalizeRoomId } from './playback-validation.js';
import { PlaybackService } from './playback.service.js';
import { YouTubePlaybackEligibilityService } from './youtube-playback-eligibility.service.js';

@Controller('rooms')
export class YouTubePlaybackEligibilityController {
  constructor(
    private readonly auth: AuthService,
    private readonly playback: PlaybackService,
    private readonly eligibility: YouTubePlaybackEligibilityService,
  ) {}

  @Get(':id/playback/youtube/:videoId/eligibility')
  @Header('Cache-Control', 'no-store')
  async check(@Param('id') id: string, @Param('videoId') videoId: string, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    if (!isYouTubeVideoId(videoId)) throw new NotFoundException('YouTube video not found.');
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const { playback } = await this.playback.getPlayback(normalizeRoomId(id), user.id);
    if (playback?.source.kind !== 'url' || youtubeVideoIdFromUrl(playback.source.url) !== videoId) {
      throw new NotFoundException('YouTube video not found.');
    }
    return this.eligibility.check(videoId, user.id);
  }
}
