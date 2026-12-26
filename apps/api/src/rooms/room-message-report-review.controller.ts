import { BadRequestException, Body, Controller, Get, Param, Patch, Query, Req } from '@nestjs/common';
import { readRoomMessageReportDecision } from '../../../../packages/contracts/room-message-report-review.js';
import type { RoomMessageReportReviewPage, RoomMessageReportReviewResult } from '../../../../packages/contracts/room-message-report-review.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomId } from './room-route-input.js';
import { reportId, reportReviewPageInput } from './room-message-report-review-input.js';
import { RoomMessageReportReviewService } from './room-message-report-review.service.js';

@Controller('rooms')
export class RoomMessageReportReviewController {
  constructor(private readonly auth: AuthService, private readonly reports: RoomMessageReportReviewService) {}

  @Get(':id/message-reports')
  async list(@Param('id') id: string, @Query() query: unknown, @Req() request: SessionRequest): Promise<RoomMessageReportReviewPage> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    return this.reports.list(roomId(id), user.id, reportReviewPageInput(query));
  }

  @Patch(':id/message-reports/:reportId')
  async review(@Param('id') id: string, @Param('reportId') requestedId: string, @Body() body: unknown, @Req() request: SessionRequest): Promise<RoomMessageReportReviewResult> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const decision = readRoomMessageReportDecision(body);
    if (!decision) throw new BadRequestException('Choose a valid report decision.');
    return this.reports.review(roomId(id), user.id, reportId(requestedId), decision);
  }
}
