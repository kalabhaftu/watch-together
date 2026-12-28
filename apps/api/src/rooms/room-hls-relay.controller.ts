import { BadRequestException, Controller, Delete, Get, Header, HttpCode, Param, Post, Put, Req, Res, Body } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomHlsRelayService } from './room-hls-relay.service.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function id(value: string) {
  if (!UUID.test(value)) throw new BadRequestException('Invalid HLS relay identifier.');
  return value.toLowerCase();
}
type Reply = { header(name: string, value: string | number): Reply; send(body: unknown): unknown };

@Controller('rooms/:roomId/hls-relay')
export class RoomHlsRelayController {
  constructor(private readonly auth: AuthService, private readonly limiter: AuthRateLimiter,
    private readonly relay: RoomHlsRelayService) {}

  private user(request: SessionRequest) {
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }

  @Post()
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  async create(@Param('roomId') roomId: string, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.user(request);
    await this.limiter.consumeShared('room-hls-create', user.id, 12, 60_000);
    return this.relay.create(id(roomId), user.id);
  }

  @Put(':sessionId/:file')
  @Header('Cache-Control', 'private, no-store')
  async upload(@Param('roomId') roomId: string, @Param('sessionId') sessionId: string,
    @Param('file') file: string, @Req() request: SessionRequest, @Body() body: unknown) {
    assertAllowedBrowserOrigin(request);
    const user = await this.user(request);
    await this.limiter.consumeShared('room-hls-upload', user.id, 600, 60_000);
    return this.relay.upload(id(roomId), id(sessionId), file, user.id, body);
  }

  @Get(':sessionId/:file')
  async read(@Param('roomId') roomId: string, @Param('sessionId') sessionId: string,
    @Param('file') file: string, @Req() request: SessionRequest, @Res() response: Reply) {
    const user = await this.user(request);
    const result = await this.relay.read(id(roomId), id(sessionId), file, user.id);
    return response.header('Content-Type', result.type).header('Content-Length', result.bytes.length)
      .header('Cache-Control', 'private, no-store').header('Vary', 'Cookie')
      .header('X-Content-Type-Options', 'nosniff').send(result.bytes);
  }

  @Delete(':sessionId')
  @Header('Cache-Control', 'private, no-store')
  async remove(@Param('roomId') roomId: string, @Param('sessionId') sessionId: string, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.user(request);
    return this.relay.remove(id(roomId), id(sessionId), user.id);
  }
}
