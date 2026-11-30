import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { parseMediaSourceInput } from '../media/media-source.js';
import { PersonalWatchlistService } from './personal-watchlist.service.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function rejectQuery(value: unknown): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException('This watchlist route does not accept query parameters.');
  }
}

function itemId(value: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException('Watchlist item identifier is invalid.');
  return value.toLowerCase();
}

@Controller('watchlist')
export class PersonalWatchlistController {
  constructor(
    private readonly auth: AuthService,
    private readonly watchlist: PersonalWatchlistService,
  ) {}

  @Get()
  async list(@Query() query: unknown, @Req() request: SessionRequest) {
    rejectQuery(query);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.watchlist.list(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async add(@Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.watchlist.add(user.id, parseMediaSourceInput(body));
  }

  @Delete(':itemId')
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param('itemId') id: string,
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
    return this.watchlist.remove(user.id, itemId(id));
  }
}
