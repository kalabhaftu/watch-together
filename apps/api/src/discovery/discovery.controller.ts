import {
  BadRequestException,
  Controller,
  Get,
  Header,
  Param,
  Query,
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { DiscoveryService } from './discovery.service.js';

const MAX_PAGE = 500;

@Controller('discovery')
export class DiscoveryController {
  constructor(
    private readonly auth: AuthService,
    private readonly discovery: DiscoveryService,
  ) {}

  @Get('trending')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async trending(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    const input = parseQuery(query, ['page', 'window']);
    const page = parsePage(input.page);
    const window = input.window === undefined ? 'week' : input.window;
    if (window !== 'day' && window !== 'week') {
      throw new BadRequestException('Trending window must be day or week.');
    }
    return this.discovery.trending(user.id, page, window);
  }

  @Get('search')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async search(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    const input = parseQuery(query, ['query', 'mediaType', 'page']);
    const searchText = input.query?.trim();
    if (!searchText || [...searchText].length > 120 || /[\u0000-\u001f\u007f]/.test(searchText)) {
      throw new BadRequestException('Search query must contain 1 to 120 characters.');
    }
    const mediaType = input.mediaType ?? 'all';
    if (mediaType !== 'all' && mediaType !== 'movie' && mediaType !== 'tv') {
      throw new BadRequestException('Media type must be all, movie, or tv.');
    }
    return this.discovery.search(user.id, searchText, mediaType, parsePage(input.page));
  }

  @Get('genres')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async genres(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    const input = parseQuery(query, ['mediaType']);
    return this.discovery.genres(user.id, parseMediaType(input.mediaType));
  }

  @Get('browse')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async browse(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.currentUser(request);
    const input = parseQuery(query, ['mediaType', 'genreId', 'page']);
    const mediaType = parseMediaType(input.mediaType);
    const genreId = input.genreId && /^[1-9]\d{0,9}$/.test(input.genreId) ? Number(input.genreId) : 0;
    if (!Number.isSafeInteger(genreId) || genreId < 1 || genreId > 2_147_483_647) {
      throw new BadRequestException('Genre identifier is invalid.');
    }
    return this.discovery.byGenre(user.id, mediaType, genreId, parsePage(input.page));
  }

  @Get(':mediaType/:id')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async details(
    @Param('mediaType') rawMediaType: string,
    @Param('id') rawId: string,
    @Query() query: unknown,
    @Req() request: SessionRequest,
  ) {
    const user = await this.currentUser(request);
    parseQuery(query, []);
    if (rawMediaType !== 'movie' && rawMediaType !== 'tv') {
      throw new BadRequestException('Media type must be movie or tv.');
    }
    if (!/^[1-9]\d{0,9}$/.test(rawId)) {
      throw new BadRequestException('Media identifier is invalid.');
    }
    const id = Number(rawId);
    if (!Number.isSafeInteger(id) || id > 2_147_483_647) {
      throw new BadRequestException('Media identifier is invalid.');
    }
    return this.discovery.details(user.id, rawMediaType, id);
  }

  private currentUser(request: SessionRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}

function parseMediaType(value: string | undefined): 'movie' | 'tv' {
  if (value !== 'movie' && value !== 'tv') throw new BadRequestException('Media type must be movie or tv.');
  return value;
}

function parseQuery(value: unknown, allowedKeys: string[]): Record<string, string | undefined> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('Query parameters are invalid.');
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (!allowedKeys.includes(key)) throw new BadRequestException('Query parameters are invalid.');
  }
  const parsed: Record<string, string | undefined> = {};
  for (const key of allowedKeys) {
    const candidate = record[key];
    if (candidate === undefined) {
      parsed[key] = undefined;
      continue;
    }
    if (typeof candidate !== 'string') throw new BadRequestException('Query parameters are invalid.');
    parsed[key] = candidate;
  }
  return parsed;
}

function parsePage(value: string | undefined): number {
  if (value === undefined) return 1;
  if (!/^[1-9]\d{0,2}$/.test(value)) throw new BadRequestException('Page must be between 1 and 500.');
  const page = Number(value);
  if (!Number.isSafeInteger(page) || page > MAX_PAGE) {
    throw new BadRequestException('Page must be between 1 and 500.');
  }
  return page;
}
