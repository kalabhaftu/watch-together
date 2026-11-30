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
  Req,
} from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { BlocksService } from './blocks.service.js';

type BlocksRequest = {
  headers: {
    cookie?: string | string[];
    origin?: string | string[];
    'sec-fetch-site'?: string | string[];
  };
};

function sessionFromCookieHeader(cookieHeader: string | string[] | undefined, name: string): string | null {
  const header = typeof cookieHeader === 'string' ? cookieHeader : undefined;
  if (!header) return null;

  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim() || null;
  }
  return null;
}

function uuid(value: string, field: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) {
    throw new BadRequestException(`${field} is invalid.`);
  }
  return value.toLowerCase();
}

function blockedUserId(value: unknown): string {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new BadRequestException('A JSON object is required.');
  }
  const body = value as Record<string, unknown>;
  if (Object.keys(body).length !== 1 || typeof body.userId !== 'string') {
    throw new BadRequestException('Only userId can be provided.');
  }
  return uuid(body.userId, 'User identifier');
}

function assertAllowedBrowserOrigin(request: BlocksRequest): void {
  const originHeader = request.headers.origin;
  const fetchSiteHeader = request.headers['sec-fetch-site'];
  if (Array.isArray(originHeader) || Array.isArray(fetchSiteHeader)) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  const origin = originHeader;
  const fetchSite = fetchSiteHeader;
  if (origin === undefined) {
    if (fetchSite === 'cross-site') throw new ForbiddenException('Cross-site requests are not allowed.');
    return;
  }

  const allowedOrigins = new Set<string>();
  const configured = process.env.WEB_ORIGIN || (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:3000');
  if (configured) {
    try {
      const parsed = new URL(configured);
      const secureInProduction = process.env.NODE_ENV !== 'production' || parsed.protocol === 'https:';
      if (['http:', 'https:'].includes(parsed.protocol) && secureInProduction && !parsed.username && !parsed.password) {
        allowedOrigins.add(parsed.origin);
      }
    } catch {
      // Invalid configuration fails closed for browser requests.
    }
  }
  if (process.env.NODE_ENV === 'development') {
    allowedOrigins.add('http://localhost:3000');
    allowedOrigins.add('http://127.0.0.1:3000');
  }

  let parsedOrigin: URL;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new ForbiddenException('Request origin is not allowed.');
  }
  if (
    !allowedOrigins.has(parsedOrigin.origin) ||
    origin !== parsedOrigin.origin ||
    !['http:', 'https:'].includes(parsedOrigin.protocol) ||
    fetchSite === 'cross-site'
  ) {
    throw new ForbiddenException('Request origin is not allowed.');
  }
}

@Controller('blocks')
export class BlocksController {
  constructor(
    private readonly auth: AuthService,
    private readonly blocks: BlocksService,
  ) {}

  @Get()
  async list(@Req() request: BlocksRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.blocks.listForUser(user.id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async block(@Body() body: unknown, @Req() request: BlocksRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.blocks.block(user.id, blockedUserId(body));
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.OK)
  async unblock(@Param('userId') userId: string, @Req() request: BlocksRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.blocks.unblock(user.id, uuid(userId, 'User identifier'));
  }
}
