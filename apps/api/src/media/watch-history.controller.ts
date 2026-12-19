import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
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
import { parseRecordWatchHistoryInput } from './watch-history.contracts.js';
import { WatchHistoryService } from './watch-history.service.js';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function rejectQuery(value: unknown): void {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || Object.keys(value).length !== 0) {
    throw new BadRequestException('This watch-history route does not accept query parameters.');
  }
}

function itemId(value: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException('Watch history item identifier is invalid.');
  return value.toLowerCase();
}

function rejectBody(value: unknown): void {
  if (value !== undefined) throw new BadRequestException('This watch-history route does not accept a body.');
}

@Controller('watch-history')
export class WatchHistoryController {
  constructor(
    private readonly auth: AuthService,
    private readonly history: WatchHistoryService,
  ) {}

  @Get()
  async list(@Query() query: unknown, @Req() request: SessionRequest) {
    rejectQuery(query);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.history.list(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.OK)
  async record(@Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = parseRecordWatchHistoryInput(body);
    if (input.expectedAccountId !== user.id.toLowerCase()) {
      throw new ForbiddenException('The signed-in account changed before watch history was saved.');
    }
    return this.history.record(user.id, input);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(
    @Param('id') id: string,
    @Body() body: unknown,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    rejectBody(body);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.history.remove(user.id, itemId(id));
  }

  @Delete()
  @HttpCode(HttpStatus.OK)
  async clear(@Body() body: unknown, @Query() query: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    rejectQuery(query);
    rejectBody(body);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.history.clear(user.id);
  }
}
