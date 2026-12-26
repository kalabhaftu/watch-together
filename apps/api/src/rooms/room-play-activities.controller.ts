import { BadRequestException, Body, Controller, Get, Param, Post, Req } from '@nestjs/common';
import { readRoomActivityCommand } from '../../../../packages/contracts/room-play-activity-validation.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { activityKind, RoomPlayActivitiesService } from './room-play-activities.service.js';
@Controller('rooms')
export class RoomPlayActivitiesController {
  constructor(private readonly auth: AuthService, private readonly activities: RoomPlayActivitiesService) {}
  private user(request: SessionRequest) { return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName())); }
  @Get(':id/activities/current')
  async current(@Param('id') id: string, @Req() request: SessionRequest) { return this.activities.current(roomId(id), (await this.user(request)).id); }
  @Post(':id/activities')
  async create(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const kind = activityKind(body && typeof body === 'object' && 'kind' in body ? body.kind : null);
    if (!kind) throw new BadRequestException('Invalid activity.');
    return this.activities.create(roomId(id), (await this.user(request)).id, kind);
  }
  @Post(':id/activities/:sessionId/commands')
  async command(@Param('id') id: string, @Param('sessionId') sessionId: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    if (!body || typeof body !== 'object' || !('expectedRevision' in body) || !Number.isSafeInteger(body.expectedRevision) ||
      typeof body.expectedRevision !== 'number' || body.expectedRevision < 0 || !('command' in body)) throw new BadRequestException('Invalid activity command.');
    const command = readRoomActivityCommand(body.command);
    if (!command) throw new BadRequestException('Invalid activity command.');
    return this.activities.command(roomId(id), roomId(sessionId), (await this.user(request)).id, body.expectedRevision, command);
  }
}
