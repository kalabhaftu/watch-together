import { BadRequestException, Body, Controller, Header, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { MediaDownloadUrlService } from './media-download-url.service.js';

@Controller('media-library')
export class MediaDownloadUrlController {
  constructor(
    private readonly auth: AuthService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly downloads: MediaDownloadUrlService,
  ) {}

  @Post(':assetId/download-url')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @Header('Vary', 'Cookie')
  @Header('Referrer-Policy', 'no-referrer')
  async issue(@Param('assetId') assetId: string, @Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assetId) ||
      (body !== undefined && body !== null) || !query || typeof query !== 'object' ||
      Array.isArray(query) || Object.keys(query).length !== 0) {
      throw new BadRequestException('Media download request is invalid.');
    }
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    await this.rateLimiter.consumeShared('media-download-url', user.id, 120, 60 * 60 * 1_000);
    return this.downloads.issue(user.id, assetId.toLowerCase());
  }
}
