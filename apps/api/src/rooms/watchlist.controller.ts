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
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type RoomRequest } from './room-http.js';
import { WatchlistService, type CreateWatchlistItemInput } from './watchlist.service.js';

function asObject(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  return value as Record<string, unknown>;
}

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

function createWatchlistInput(value: unknown): CreateWatchlistItemInput {
  const body = asObject(value);
  const keys = Object.keys(body);
  if (
    !Object.hasOwn(body, 'sourceUrl') ||
    keys.some((key) => key !== 'sourceUrl' && key !== 'title')
  ) {
    throw new BadRequestException('Provide a media URL and an optional title.');
  }

  const sourceUrl = body.sourceUrl;
  if (
    typeof sourceUrl !== 'string' ||
    !sourceUrl.trim() ||
    Buffer.byteLength(sourceUrl, 'utf8') > 2_048 ||
    /[\u0000-\u001f\u007f-\u009f]/u.test(sourceUrl)
  ) {
    throw new BadRequestException('The media URL is invalid.');
  }

  let title: string | undefined;
  if (Object.hasOwn(body, 'title')) {
    if (typeof body.title !== 'string') throw new BadRequestException('Title must be text.');
    title = body.title;
    const trimmed = title.trim();
    if (
      trimmed &&
      (Array.from(trimmed).length > 120 || Buffer.byteLength(trimmed, 'utf8') > 480 || /[\u0000-\u001f\u007f-\u009f]/u.test(trimmed))
    ) {
      throw new BadRequestException('Title must be plain text up to 120 characters.');
    }
  }

  return { sourceUrl, ...(title === undefined ? {} : { title }) };
}

@Controller('rooms')
export class WatchlistController {
  constructor(
    private readonly auth: AuthService,
    private readonly watchlist: WatchlistService,
  ) {}

  @Get(':id/watchlist')
  async list(@Param('id') id: string, @Query() query: unknown, @Req() request: RoomRequest) {
    rejectQuery(query);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.watchlist.list(roomId(id, 'Room identifier'), user.id);
  }

  @Post(':id/watchlist')
  @HttpCode(HttpStatus.CREATED)
  async add(
    @Param('id') id: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: RoomRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.watchlist.add(roomId(id, 'Room identifier'), user.id, createWatchlistInput(body));
  }

  @Delete(':id/watchlist/:itemId')
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: RoomRequest,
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
