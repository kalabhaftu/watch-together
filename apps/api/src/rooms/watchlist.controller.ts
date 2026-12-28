import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { parseMediaSourceInput } from '../media/media-source.js';
import { sendPrivateConditionalJson, type ConditionalJsonReply } from '../http/private-conditional-json.js';
import { WatchlistService } from './watchlist.service.js';

function roomId(value: string, label: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException(`${label} is invalid.`);
  }
  return value.toLowerCase();
}

function rejectQuery(value: unknown): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException('This watchlist route does not accept query parameters.');
  }
}

@Controller('rooms')
export class WatchlistController {
  constructor(
    private readonly auth: AuthService,
    private readonly watchlist: WatchlistService,
  ) {}

  @Get(':id/watchlist')
  async list(
    @Param('id') id: string,
    @Query() query: unknown,
    @Req() request: SessionRequest,
    @Headers('if-none-match') validator: string | string[] | undefined,
    @Res() reply: ConditionalJsonReply,
  ) {
    rejectQuery(query);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const result = await this.watchlist.list(roomId(id, 'Room identifier'), user.id);
    return sendPrivateConditionalJson(reply, validator, result);
  }

  @Post(':id/watchlist')
  @HttpCode(HttpStatus.CREATED)
  async add(
    @Param('id') id: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.watchlist.add(roomId(id, 'Room identifier'), user.id, parseMediaSourceInput(body));
  }

  @Delete(':id/watchlist/:itemId')
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    if (body !== undefined) throw new BadRequestException('This watchlist route does not accept a body.');
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.watchlist.remove(
      roomId(id, 'Room identifier'),
      roomId(itemId, 'Watchlist item identifier'),
      user.id,
    );
  }
}
