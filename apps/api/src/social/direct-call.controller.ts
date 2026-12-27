import { BadRequestException, Body, Controller, Get, Header, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { readDirectCallStart } from '../../../../packages/contracts/direct-calls.js';
import { DirectCallService } from './direct-call.service.js';
import { readDirectMessageIdentifier } from './direct-message-validation.js';
import {
  assertAllowedDirectMessageBrowserOrigin, directMessageSessionFromCookie, type DirectMessageRequest,
} from './direct-message-request.js';

@Controller('direct-calls')
export class DirectCallController {
  constructor(private readonly auth: AuthService, private readonly calls: DirectCallService) {}

  @Get('open')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async open(@Req() request: DirectMessageRequest) {
    return this.calls.openForUser((await this.currentUser(request)).id);
  }

  @Get('conversations/:id/call')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async current(@Param('id') id: string, @Req() request: DirectMessageRequest) {
    return this.calls.current(readDirectMessageIdentifier(id, 'Conversation identifier'), (await this.currentUser(request)).id);
  }

  @Post('conversations/:id/call')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @HttpCode(HttpStatus.OK)
  async start(@Param('id') id: string, @Body() body: unknown, @Req() request: DirectMessageRequest) {
    assertAllowedDirectMessageBrowserOrigin(request);
    const user = await this.currentUser(request);
    const input = readDirectCallStart(body);
    if (!input) throw new BadRequestException('Call request is invalid.');
    return this.calls.start(readDirectMessageIdentifier(id, 'Conversation identifier'), user.id, input);
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async read(@Param('id') id: string, @Req() request: DirectMessageRequest) {
    return this.calls.read(readDirectMessageIdentifier(id, 'Call identifier'), (await this.currentUser(request)).id);
  }

  @Post(':id/accept')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @HttpCode(HttpStatus.OK)
  accept(@Param('id') id: string, @Body() body: unknown, @Req() request: DirectMessageRequest) {
    return this.act(id, body, request, 'accept');
  }

  @Post(':id/decline')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @HttpCode(HttpStatus.OK)
  decline(@Param('id') id: string, @Body() body: unknown, @Req() request: DirectMessageRequest) {
    return this.act(id, body, request, 'decline');
  }

  @Post(':id/end')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @HttpCode(HttpStatus.OK)
  end(@Param('id') id: string, @Body() body: unknown, @Req() request: DirectMessageRequest) {
    return this.act(id, body, request, 'end');
  }

  @Post(':id/token')
  @Header('Cache-Control', 'private, no-store, max-age=0')
  @HttpCode(HttpStatus.OK)
  async token(@Param('id') id: string, @Body() body: unknown, @Req() request: DirectMessageRequest) {
    assertAllowedDirectMessageBrowserOrigin(request);
    this.requireEmptyBody(body);
    return this.calls.token(readDirectMessageIdentifier(id, 'Call identifier'), (await this.currentUser(request)).id);
  }

  private async act(id: string, body: unknown, request: DirectMessageRequest, action: 'accept' | 'decline' | 'end') {
    assertAllowedDirectMessageBrowserOrigin(request);
    this.requireEmptyBody(body);
    return this.calls.act(readDirectMessageIdentifier(id, 'Call identifier'), (await this.currentUser(request)).id, action);
  }

  private requireEmptyBody(body: unknown) {
    if (body !== undefined) throw new BadRequestException('This call route does not accept a body.');
  }

  private currentUser(request: DirectMessageRequest) {
    return this.auth.currentUser(
      directMessageSessionFromCookie(request.headers.cookie, this.auth.getSessionCookieName()),
    );
  }
}
