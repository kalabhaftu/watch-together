import { BadRequestException, Controller, Delete, Get, Param, PayloadTooLargeException, Put, Req, Res, Body } from '@nestjs/common';
import type { Readable } from 'node:stream';
import { MAX_ROOM_COVER_BYTES } from '../../../../packages/contracts/room-cover.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomCoversService } from './room-covers.service.js';
import { roomId } from './room-route-input.js';

type Request = SessionRequest & { headers: SessionRequest['headers'] & { 'content-type'?: string | string[]; 'content-length'?: string | string[] } };
type Reply = { header(name: string, value: string): Reply; send(body: Buffer): unknown };

@Controller('rooms')
export class RoomCoversController {
  constructor(private readonly auth: AuthService, private readonly covers: RoomCoversService) {}

  private async userId(request: Request) {
    return (await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()))).id;
  }

  @Get(':id/cover/settings')
  async settings(@Param('id') id: string, @Req() request: Request) {
    return this.covers.settings(roomId(id), await this.userId(request));
  }

  @Get(':id/cover')
  async image(@Param('id') id: string, @Req() request: Request, @Res() reply: Reply) {
    const image = await this.covers.image(roomId(id), await this.userId(request));
    return reply.header('Content-Type', 'image/png').header('Cache-Control', 'private, no-store')
      .header('Vary', 'Cookie').header('X-Content-Type-Options', 'nosniff').send(image);
  }

  @Put(':id/cover')
  async save(@Param('id') id: string, @Body() body: unknown, @Req() request: Request) {
    assertAllowedBrowserOrigin(request);
    if (request.headers['content-type'] !== 'application/octet-stream' || !body || typeof body !== 'object' ||
      !('pipe' in body) || typeof body.pipe !== 'function') throw new BadRequestException('A streamed PNG upload is required.');
    const length = request.headers['content-length'];
    if (length !== undefined && (typeof length !== 'string' || !/^\d{1,10}$/.test(length))) throw new BadRequestException('Invalid content length.');
    if (length !== undefined && Number(length) > MAX_ROOM_COVER_BYTES) throw new PayloadTooLargeException('Room covers must be 512 KiB or smaller.');
    return this.covers.save(roomId(id), await this.userId(request), body as Readable);
  }

  @Delete(':id/cover')
  async remove(@Param('id') id: string, @Body() body: unknown, @Req() request: Request) {
    assertAllowedBrowserOrigin(request);
    if (body != null || request.headers['content-type'] !== undefined ||
      (request.headers['content-length'] !== undefined && request.headers['content-length'] !== '0')) throw new BadRequestException('This route does not accept a body.');
    return this.covers.remove(roomId(id), await this.userId(request));
  }
}
