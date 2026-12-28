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
  Put,
  Req,
  Res,
} from '@nestjs/common';
import {
  readSharedBrowserControllerRequest,
  readSharedBrowserStartRequest,
} from '../../../../packages/contracts/shared-browser.js';
import { AuthService } from '../auth/auth.service.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import {
  assertAllowedBrowserOrigin,
  sessionFromCookieHeader,
  type SessionRequest,
} from '../auth/session-http.js';
import { roomId as parseRoomId } from '../rooms/room-route-input.js';
import { SharedBrowserLifecycleService } from './shared-browser.lifecycle.service.js';
import { sharedBrowserGatewayPublicOrigin } from './shared-browser-public-origin.js';

type SharedBrowserRequest = SessionRequest & {
  hostname?: string;
  protocol?: string;
};

type SharedBrowserReply = { header(name: string, value: string | number): SharedBrowserReply };

const COOKIE_NAME = 'watch_shared_browser';
const START_REQUESTS_PER_USER_PER_MINUTE = 6;
const STATUS_REQUESTS_PER_USER_PER_MINUTE = 120;
const JOIN_REQUESTS_PER_USER_PER_MINUTE = 60;
const CONTROL_REQUESTS_PER_USER_PER_MINUTE = 60;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function parseSessionId(value: string): string {
  if (!UUID_PATTERN.test(value)) throw new BadRequestException('Shared browser session identifier is invalid.');
  return value.toLowerCase();
}

function isDevelopmentLocalHttp(request: SharedBrowserRequest): boolean {
  if (process.env.NODE_ENV !== 'development' || request.protocol !== 'http') return false;
  const hostname = request.hostname?.toLowerCase().replace(/\.$/u, '');
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]' || hostname === '::1';
}

@Controller('rooms')
export class SharedBrowserController {
  constructor(
    private readonly auth: AuthService,
    private readonly sharedBrowser: SharedBrowserLifecycleService,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  @Put(':roomId/shared-browser/session')
  @HttpCode(HttpStatus.OK)
  async start(@Param('roomId') rawRoomId: string, @Body() body: unknown, @Req() request: SharedBrowserRequest) {
    this.sharedBrowser.assertEnabled();
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readSharedBrowserStartRequest(body);
    if (!input) throw new BadRequestException('A valid shared browser start request is required.');
    await this.rateLimiter.consumeShared('shared-browser-start', user.id, START_REQUESTS_PER_USER_PER_MINUTE, 60_000);
    return this.sharedBrowser.start(
      parseRoomId(rawRoomId), user.id, input.requestId, input.screen, input.durationSeconds, input.cloudProfileId,
    );
  }

  @Get(':roomId/shared-browser/session')
  async get(@Param('roomId') rawRoomId: string, @Req() request: SharedBrowserRequest) {
    this.sharedBrowser.assertEnabled();
    const user = await this.currentUser(request);
    await this.rateLimiter.consumeShared('shared-browser-status', user.id, STATUS_REQUESTS_PER_USER_PER_MINUTE, 60_000);
    return this.sharedBrowser.get(parseRoomId(rawRoomId), user.id);
  }

  @Get(':roomId/shared-browser/options')
  async options(@Param('roomId') rawRoomId: string, @Req() request: SharedBrowserRequest) {
    this.sharedBrowser.assertEnabled();
    const user = await this.currentUser(request);
    await this.rateLimiter.consumeShared('shared-browser-options', user.id, STATUS_REQUESTS_PER_USER_PER_MINUTE, 60_000);
    return this.sharedBrowser.options(parseRoomId(rawRoomId), user.id);
  }

  @Get(':roomId/shared-browser/cloud-profiles')
  async cloudProfiles(@Param('roomId') rawRoomId: string, @Req() request: SharedBrowserRequest) {
    this.sharedBrowser.assertEnabled();
    const user = await this.currentUser(request);
    await this.rateLimiter.consumeShared('shared-browser-cloud-profiles', user.id, STATUS_REQUESTS_PER_USER_PER_MINUTE, 60_000);
    return this.sharedBrowser.cloudProfiles(parseRoomId(rawRoomId), user.id);
  }

  @Get(':roomId/shared-browser/screen-presets')
  async screenPresets(@Param('roomId') rawRoomId: string, @Req() request: SharedBrowserRequest) {
    this.sharedBrowser.assertEnabled();
    const user = await this.currentUser(request);
    await this.rateLimiter.consumeShared('shared-browser-screen-presets', user.id, STATUS_REQUESTS_PER_USER_PER_MINUTE, 60_000);
    return this.sharedBrowser.screenPresets(parseRoomId(rawRoomId), user.id);
  }

  @Post(':roomId/shared-browser/session/:sessionId/join-credential')
  @HttpCode(HttpStatus.OK)
  async joinCredential(
    @Param('roomId') rawRoomId: string,
    @Param('sessionId') rawSessionId: string,
    @Req() request: SharedBrowserRequest,
    @Res({ passthrough: true }) reply: SharedBrowserReply,
  ) {
    this.sharedBrowser.assertEnabled();
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    const roomId = parseRoomId(rawRoomId);
    const sessionId = parseSessionId(rawSessionId);
    await this.rateLimiter.consumeShared('shared-browser-join', user.id, JOIN_REQUESTS_PER_USER_PER_MINUTE, 60_000);
    const credential = await this.sharedBrowser.issueJoinCredential(roomId, sessionId, user.id);
    const maxAge = Math.max(1, Math.floor((Date.parse(credential.expiresAt) - Date.now()) / 1_000));
    const secure = !isDevelopmentLocalHttp(request);
    const cookie = [
      `${COOKIE_NAME}=${credential.token}`,
      `Path=${credential.gatewayPath}`,
      `Max-Age=${maxAge}`,
      `Expires=${new Date(credential.expiresAt).toUTCString()}`,
      'HttpOnly',
      'SameSite=Strict',
      ...(secure ? ['Secure'] : []),
    ].join('; ');
    reply.header('Set-Cookie', cookie);
    reply.header('Cache-Control', 'no-store');
    // Native clients require this validated origin and refuse to connect when absent.
    // Web clients continue using the same-origin gateway route.
    const gatewayOrigin = sharedBrowserGatewayPublicOrigin();
    if (gatewayOrigin) reply.header('X-Watch-Shared-Browser-Origin', gatewayOrigin);
    return { gatewayPath: credential.gatewayPath, expiresAt: credential.expiresAt };
  }

  @Put(':roomId/shared-browser/session/:sessionId/controller')
  @HttpCode(HttpStatus.OK)
  async setController(
    @Param('roomId') rawRoomId: string,
    @Param('sessionId') rawSessionId: string,
    @Body() body: unknown,
    @Req() request: SharedBrowserRequest,
  ) {
    this.sharedBrowser.assertEnabled();
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readSharedBrowserControllerRequest(body);
    if (!input) throw new BadRequestException('A valid controller assignment and expectedRevision are required.');
    // Revoking control must remain available even after a request limit is reached.
    if (input.targetUserId !== null) {
      await this.rateLimiter.consumeShared('shared-browser-control', user.id, CONTROL_REQUESTS_PER_USER_PER_MINUTE, 60_000);
    }
    return this.sharedBrowser.setController(
      parseRoomId(rawRoomId),
      parseSessionId(rawSessionId),
      user.id,
      input.targetUserId,
      input.expectedRevision,
    );
  }

  @Delete(':roomId/shared-browser/session/:sessionId')
  @HttpCode(HttpStatus.OK)
  async stop(
    @Param('roomId') rawRoomId: string,
    @Param('sessionId') rawSessionId: string,
    @Req() request: SharedBrowserRequest,
  ) {
    this.sharedBrowser.assertEnabled();
    assertAllowedBrowserOrigin(request);
    const user = await this.currentUser(request);
    return this.sharedBrowser.stop(parseRoomId(rawRoomId), parseSessionId(rawSessionId), user.id);
  }

  private async currentUser(request: SharedBrowserRequest) {
    return this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
