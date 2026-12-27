import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { PlaybackService } from './playback.service.js';
import { parsePlaybackCommand, playbackRequestId } from './playback-input.js';
import { readQueuePlaybackInput } from '../../../../packages/contracts/room-playback.js';
import { normalizeRoomId } from './playback-validation.js';

@Controller('rooms')
export class PlaybackController {
  constructor(
    private readonly auth: AuthService,
    private readonly playback: PlaybackService,
  ) {}

  @Get(':id/playback')
  async getPlayback(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.getPlayback(normalizeRoomId(id), user.id);
  }

  @Post(':id/playback/command')
  @HttpCode(HttpStatus.OK)
  async command(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.playback.command(normalizeRoomId(id), user.id, parsePlaybackCommand(body), playbackRequestId(body));
  }

  @Post(':id/queue/next')
  @HttpCode(HttpStatus.OK)
  async nextQueueItem(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readQueuePlaybackInput(body);
    if (!input) throw new BadRequestException('Refresh the queue and choose a video.');
    return this.playback.nextQueueItem(normalizeRoomId(id), user.id, input.expectedRevision, input.itemId, playbackRequestId(body));
  }
}
