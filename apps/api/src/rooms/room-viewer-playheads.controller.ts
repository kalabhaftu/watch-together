import { BadRequestException, Body, Controller, Delete, Get, Header, HttpCode, HttpStatus, Param, Put, Req } from '@nestjs/common';
import { readRoomViewerPlayheadInput } from '../../../../packages/contracts/room-viewer-playheads.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { RoomViewerPlayheadsService } from './room-viewer-playheads.service.js';

@Controller('rooms')
export class RoomViewerPlayheadsController {
  constructor(private readonly auth: AuthService, private readonly playheads: RoomViewerPlayheadsService) {}

  private async user(request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }

  @Get(':id/viewer-playheads')
  @Header('Cache-Control', 'private, no-store')
  async get(@Param('id') id: string, @Req() request: SessionRequest) {
    return this.playheads.get(roomId(id), (await this.user(request)).id);
  }

  @Put(':id/viewer-playheads')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store')
  async put(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    const user = await this.user(request);
    const input = readRoomViewerPlayheadInput(body);
    if (!input) throw new BadRequestException('Invalid viewer playhead.');
    return this.playheads.put(roomId(id), user.id, input);
  }

  @Delete(':id/viewer-playheads')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Header('Cache-Control', 'private, no-store')
  async clear(@Param('id') id: string, @Req() request: SessionRequest) {
    await this.playheads.clear(roomId(id), (await this.user(request)).id);
  }
}
