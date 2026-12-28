import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, Req } from '@nestjs/common';
import { readBufferingPauseRequest, readBufferingPauseSetting } from '../../../../packages/contracts/room-buffering-pause.js';
import { AuthService } from '../auth/auth.service.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomBufferingPauseService } from './room-buffering-pause.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomBufferingPauseController {
  constructor(private readonly auth: AuthService, private readonly buffering: RoomBufferingPauseService,
    private readonly limiter: AuthRateLimiter) {}

  @Get(':id/playback-buffering')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    return this.buffering.get(roomId(id), user.id);
  }

  @Put(':id/playback-buffering')
  async update(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readBufferingPauseSetting(body);
    if (!input) throw new BadRequestException('A boolean enabled setting is required.');
    return this.buffering.update(roomId(id), user.id, input.enabled);
  }

  @Post(':id/playback-buffering/report')
  @HttpCode(HttpStatus.OK)
  async report(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readBufferingPauseRequest(body);
    if (!input) throw new BadRequestException('A valid playback revision is required.');
    await this.limiter.consumeShared('room-buffering-pause', user.id, 12, 60_000);
    return this.buffering.report(roomId(id), user.id, input.expectedRevision);
  }

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }
}
