import { BadRequestException, Controller, Get, Header, Query, Req } from '@nestjs/common';
import { normalizeFriendSearchQuery, type FriendSearchResponse } from '../../../../packages/contracts/friend-search.js';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { FriendSearchService } from './friend-search.service.js';

function readFriendSearchQuery(value: unknown): string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Username search parameters are invalid.');
  }
  const query = value as Record<string, unknown>;
  if (Object.keys(query).length !== 1 || typeof query.q !== 'string') {
    throw new BadRequestException('Provide one exact username to search.');
  }
  const normalized = normalizeFriendSearchQuery(query.q);
  if (!normalized) throw new BadRequestException('Provide a valid username to search.');
  return normalized;
}

@Controller('friends')
export class FriendSearchController {
  constructor(
    private readonly auth: AuthService,
    private readonly friendSearch: FriendSearchService,
  ) {}

  @Get('search')
  @Header('Cache-Control', 'no-store')
  async search(
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ): Promise<FriendSearchResponse> {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.friendSearch.searchByUsername(user.id, readFriendSearchQuery(query));
  }
}
