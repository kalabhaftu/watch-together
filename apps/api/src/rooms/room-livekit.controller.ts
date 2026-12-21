import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { asRoomObject, roomId } from './room-route-input.js';
import { RoomLiveKitService } from './room-livekit.service.js';

function playbackStreamRequest(value: unknown): {
  role: 'publisher' | 'subscriber';
  sourceFingerprint: string;
  streamSessionId?: string;
} {
  const body = asRoomObject(value);
  if (
    (body.role !== 'publisher' && body.role !== 'subscriber') ||
    typeof body.sourceFingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(body.sourceFingerprint) ||
    (body.role === 'publisher' && Object.keys(body).length !== 2) ||
    (body.role === 'subscriber' && (Object.keys(body).length !== 3 || !isUuid(body.streamSessionId)))
  ) {
    throw new BadRequestException('Send a valid playback stream role and source fingerprint.');
  }
  return {
    role: body.role,
    sourceFingerprint: body.sourceFingerprint,
    ...(typeof body.streamSessionId === 'string' ? { streamSessionId: body.streamSessionId } : {}),
  };
}

function playbackStreamStopRequest(value: unknown): { sourceFingerprint: string; streamSessionId: string } {
  const body = asRoomObject(value);
  if (
    Object.keys(body).length !== 2 ||
    typeof body.sourceFingerprint !== 'string' || !/^[0-9a-f]{64}$/.test(body.sourceFingerprint) ||
    !isUuid(body.streamSessionId)
  ) {
    throw new BadRequestException('Send a valid source fingerprint and stream session identifier.');
  }
  return { sourceFingerprint: body.sourceFingerprint, streamSessionId: body.streamSessionId };
}

function isUuid(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

@Controller('rooms')
export class RoomLiveKitController {
  constructor(
    private readonly auth: AuthService,
    private readonly liveKit: RoomLiveKitService,
  ) {}

  @Get(':id/call-state')
  async callState(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.liveKit.readCallState(roomId(id), user);
  }

  @Post(':id/livekit-token')
  @HttpCode(HttpStatus.OK)
  async issueRoomToken(@Param('id') id: string, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.liveKit.issueRoomToken(roomId(id), user);
  }

  @Post(':id/playback-stream-token')
  @HttpCode(HttpStatus.OK)
  async issuePlaybackStreamToken(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = playbackStreamRequest(body);
    return this.liveKit.issuePlaybackStreamToken(
      roomId(id),
      user,
      input.role,
      input.sourceFingerprint,
      input.streamSessionId,
    );
  }

  @Post(':id/playback-stream/stop')
  @HttpCode(HttpStatus.OK)
  async stopPlaybackStream(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = playbackStreamStopRequest(body);
    return this.liveKit.stopPlaybackStream(roomId(id), user, input.sourceFingerprint, input.streamSessionId);
  }
}
