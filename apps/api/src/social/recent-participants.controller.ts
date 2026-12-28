import { Controller, Get, Header, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RecentParticipantsService } from './recent-participants.service.js';

@Controller('social/recent-participants')
export class RecentParticipantsController {
  constructor(private readonly auth: AuthService, private readonly participants: RecentParticipantsService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(@Req() request: SessionRequest) {
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return this.participants.list(user.id);
  }
}
