import { BadRequestException, Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { isP2pUuid, readP2pEnvelope, readP2pScope } from '../../../../packages/contracts/room-p2p-signals.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomP2pSignalsService } from './room-p2p-signals.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomP2pSignalsController {
  constructor(private readonly auth: AuthService, private readonly signals: RoomP2pSignalsService) {}
  private user(request: SessionRequest) {
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }
  @Post(':id/p2p-signals')
  async send(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const input = readP2pEnvelope(body);
    if (!input) throw new BadRequestException('Invalid peer signal.');
    return this.signals.send(roomId(id), (await this.user(request)).id, input);
  }
  @Get(':id/p2p-signals')
  async receive(@Param('id') id: string, @Query() query: Record<string, unknown>, @Req() request: SessionRequest) {
    const revision = typeof query.revision === 'string' && /^\d{1,15}$/.test(query.revision) ? Number(query.revision) : NaN;
    const scope = readP2pScope({ fingerprint: query.fingerprint, revision });
    if (!scope || Object.keys(query).length !== (query.peerId === undefined ? 2 : 3) ||
      (query.peerId !== undefined && !isP2pUuid(query.peerId))) throw new BadRequestException('Invalid peer scope.');
    return this.signals.receive(roomId(id), (await this.user(request)).id, scope,
      typeof query.peerId === 'string' ? query.peerId.toLowerCase() : undefined);
  }
}
