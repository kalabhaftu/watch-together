import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Ip, NotFoundException, Param, Post, Req, Res } from '@nestjs/common';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { isYouTubeVideoId } from '../../../../packages/contracts/youtube-playback.js';
import { isRoomInviteToken } from '../../../../packages/contracts/room-invite-token.js';
import { RoomGuestAccessService } from './room-guest-access.service.js';
import { AuthService } from '../auth/auth.service.js';
import { asRoomObject, requiredRoomString, roomId } from './room-route-input.js';
import { optionalRoomPassword } from './room-password-validation.js';
import { PlaybackService } from './playback.service.js';

type GuestResponse = { header(name: string, value: string): unknown };
type GuestImageResponse = { header(name: string, value: string): GuestImageResponse; send(body: Buffer): unknown };

function sessionCookieName() {
  return process.env.NODE_ENV === 'production' ? '__Host-watch_guest' : 'watch_guest';
}

@Controller('room-guest')
export class RoomGuestAccessController {
  constructor(
    private readonly guests: RoomGuestAccessService,
    private readonly auth: AuthService,
    private readonly playback: PlaybackService,
  ) {}

  @Post(':id/playback/command')
  @HttpCode(HttpStatus.OK)
  async playbackCommand(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: GuestResponse,
  ) {
    assertAllowedBrowserOrigin(request);
    response.header('cache-control', 'no-store');
    const session = sessionFromCookieHeader(request.headers.cookie, sessionCookieName());
    return this.playback.guestCommand(roomId(id), session, body);
  }

  @Post(':id/promote')
  @HttpCode(HttpStatus.OK)
  async promote(
    @Param('id') id: string,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: GuestResponse,
  ) {
    assertAllowedBrowserOrigin(request);
    response.header('cache-control', 'no-store');
    const guestSession = sessionFromCookieHeader(request.headers.cookie, sessionCookieName());
    const accountSession = sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName());
    const room = await this.guests.promote(roomId(id), guestSession, accountSession);
    const cookie = [`${sessionCookieName()}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0', 'Expires=Thu, 01 Jan 1970 00:00:00 GMT'];
    if (process.env.NODE_ENV === 'production') cookie.push('Secure');
    response.header('set-cookie', cookie.join('; '));
    return { room };
  }

  @Post('join')
  @HttpCode(HttpStatus.OK)
  async join(@Body() body: unknown, @Req() request: SessionRequest, @Ip() ip: string, @Res({ passthrough: true }) response: GuestResponse) {
    assertAllowedBrowserOrigin(request);
    const input = asRoomObject(body);
    const token = requiredRoomString(input, 'token', 43);
    if (!isRoomInviteToken(token)) throw new BadRequestException('Invitation is invalid.');
    const access = await this.guests.redeem(token, 'guest:' + ip, optionalRoomPassword(input.password), sessionFromCookieHeader(request.headers.cookie, sessionCookieName()));
    const maxAge = Math.floor(Math.max(0, access.expiresAt.getTime() - Date.now()) / 1000);
    const cookie = [`${sessionCookieName()}=${access.session}`, 'Path=/', 'HttpOnly', 'SameSite=Lax', `Max-Age=${maxAge}`];
    if (process.env.NODE_ENV === 'production') cookie.push('Secure');
    response.header('set-cookie', cookie.join('; '));
    response.header('cache-control', 'no-store');
    return { roomId: access.roomId };
  }

  @Get(':id/youtube/:videoId')
  async checkYouTube(
    @Param('id') id: string,
    @Param('videoId') videoId: string,
    @Req() request: SessionRequest,
    @Res({ passthrough: true }) response: GuestResponse,
  ) {
    response.header('cache-control', 'no-store');
    assertAllowedBrowserOrigin(request);
    if (!isYouTubeVideoId(videoId)) throw new NotFoundException('YouTube video not found.');
    const session = sessionFromCookieHeader(request.headers.cookie, sessionCookieName());
    return this.guests.checkYouTube(roomId(id), session, videoId);
  }

  @Get(':id/cover')
  async cover(@Param('id') id: string, @Req() request: SessionRequest, @Res() response: GuestImageResponse) {
    const image = await this.guests.getCover(roomId(id), sessionFromCookieHeader(request.headers.cookie, sessionCookieName()));
    return response.header('content-type', 'image/png').header('cache-control', 'private, no-store')
      .header('vary', 'Cookie').header('x-content-type-options', 'nosniff').send(image);
  }

  @Get(':id')
  async get(@Param('id') id: string, @Req() request: SessionRequest, @Res({ passthrough: true }) response: GuestResponse) {
    response.header('cache-control', 'no-store');
    return this.guests.getRoom(roomId(id), sessionFromCookieHeader(request.headers.cookie, sessionCookieName()));
  }
}
