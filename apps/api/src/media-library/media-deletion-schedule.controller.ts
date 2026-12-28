import { BadRequestException, Body, Controller, Param, Put, Req } from '@nestjs/common';
import { readMediaDeletionScheduleInput } from '../../../../packages/contracts/media-library.js';
import { AuthService } from '../auth/auth.service.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { MediaDeletionScheduleService } from './media-deletion-schedule.service.js';

@Controller('media-library')
export class MediaDeletionScheduleController {
  constructor(
    private readonly auth: AuthService,
    private readonly rateLimiter: AuthRateLimiter,
    private readonly schedules: MediaDeletionScheduleService,
  ) {}

  @Put(':assetId/deletion-schedule')
  async update(@Param('assetId') assetId: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(assetId)) {
      throw new BadRequestException('Media identifier is invalid.');
    }
    const input = readMediaDeletionScheduleInput(body);
    if (!input) throw new BadRequestException('A canonical UTC deletion timestamp or null is required.');
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    await this.rateLimiter.consumeShared('media-deletion-schedule', user.id, 120, 60 * 60 * 1_000);
    return this.schedules.update(user.id, assetId.toLowerCase(), input);
  }
}
