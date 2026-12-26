import { BadRequestException, Body, Controller, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { readRoomMessageReportRequest } from '../../../../packages/contracts/room-message-reports.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomMessageReportsService } from './room-message-reports.service.js';
import { roomReactionMessageId } from './room-reaction-validation.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomMessageReportsController {
  constructor(private readonly auth: AuthService, private readonly reports: RoomMessageReportsService) {}

  @Post(':roomId/messages/:messageId/reports')
  @HttpCode(HttpStatus.OK)
  async submit(
    @Param('roomId') rawRoomId: string, @Param('messageId') rawMessageId: string,
    @Body() body: unknown, @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readRoomMessageReportRequest(body);
    if (!input) throw new BadRequestException('Choose a valid report reason and provide at most 500 bytes of plain text.');
    return this.reports.submit(roomId(rawRoomId), roomReactionMessageId(rawMessageId), user.id, input);
  }
}
