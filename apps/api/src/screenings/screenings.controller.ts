import { BadRequestException, Body, Controller, Delete, Get, Header, Param, Post, Put, Req } from '@nestjs/common';
import {
  isScreeningId, readCreateScreeningRequest, readScreeningRsvpRequest,
} from '../../../../packages/contracts/scheduled-screenings.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from '../rooms/room-route-input.js';
import { ScreeningsService } from './screenings.service.js';

function screeningId(value: string): string {
  if (!isScreeningId(value)) throw new BadRequestException('Screening identifier is invalid.');
  return value.toLowerCase();
}

@Controller('rooms')
export class ScreeningsController {
  constructor(private readonly auth: AuthService, private readonly screenings: ScreeningsService) {}

  @Get(':roomId/screenings')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async list(@Param('roomId') id: string, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    return this.screenings.list(roomId(id), user.id);
  }

  @Post(':roomId/screenings')
  async create(@Param('roomId') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readCreateScreeningRequest(body);
    if (!input) throw new BadRequestException('A valid title and UTC start time are required.');
    return this.screenings.create(roomId(id), user.id, input);
  }

  @Put(':roomId/screenings/:screeningId/rsvp')
  async rsvp(
    @Param('roomId') id: string, @Param('screeningId') screening: string,
    @Body() body: unknown, @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readScreeningRsvpRequest(body);
    if (!input) throw new BadRequestException('A valid RSVP response is required.');
    return this.screenings.rsvp(roomId(id), screeningId(screening), user.id, input.response);
  }

  @Delete(':roomId/screenings/:screeningId')
  async cancel(@Param('roomId') id: string, @Param('screeningId') screening: string, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    return this.screenings.cancel(roomId(id), screeningId(screening), user.id);
  }

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
  }
}
