import { BadRequestException, Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req } from '@nestjs/common';
import { readRoomQueueImportRequest } from '../../../../packages/contracts/room-queue-import.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { expectedRevision, queueAddInput, queueMoveInput } from './playback-input.js';
import { normalizeRoomId } from './playback-validation.js';
import { roomMediaShareOrigin } from './room-media-share-origin.js';
import { RoomQueueService } from './room-queue.service.js';
import { RoomQueueImportService } from './room-queue-import.service.js';

@Controller('rooms')
export class RoomQueueController {
  constructor(
    private readonly auth: AuthService,
    private readonly queue: RoomQueueService,
    private readonly imports: RoomQueueImportService,
  ) {}

  @Get(':id/queue')
  async getQueue(@Param('id') id: string, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.queue.getQueue(normalizeRoomId(id), user.id);
  }

  @Post(':id/queue/import')
  @HttpCode(HttpStatus.OK)
  async importQueue(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readRoomQueueImportRequest(body, process.env.NODE_ENV === 'development');
    if (!input) throw new BadRequestException('Provide 1 to 20 valid external URLs and the current queue revision.');
    return this.imports.import(normalizeRoomId(id), user.id, input);
  }

  @Post(':id/queue')
  @HttpCode(HttpStatus.CREATED)
  async addQueueItem(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = queueAddInput(body);
    return this.queue.addQueueItem(normalizeRoomId(id), user.id, input.sourceUrl, input.title, input.localFileName);
  }

  @Post(':id/queue/media-assets/:assetId')
  @HttpCode(HttpStatus.CREATED)
  async addMediaAssetQueueItem(
    @Param('id') id: string,
    @Param('assetId') assetId: string,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const origin = roomMediaShareOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.queue.addMediaAssetQueueItem(
      normalizeRoomId(id),
      user.id,
      normalizeRoomId(assetId),
      origin,
    );
  }

  @Post(':id/queue/:itemId/remove')
  @HttpCode(HttpStatus.OK)
  async removeQueueItem(
    @Param('id') id: string,
    @Param('itemId') queueItemId: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.queue.removeQueueItem(
      normalizeRoomId(id),
      user.id,
      normalizeRoomId(queueItemId),
      expectedRevision(body),
    );
  }

  @Post(':id/queue/:itemId/move')
  @HttpCode(HttpStatus.OK)
  async moveQueueItem(
    @Param('id') id: string,
    @Param('itemId') queueItemId: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const move = queueMoveInput(body);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    return this.queue.moveQueueItem(
      normalizeRoomId(id),
      user.id,
      normalizeRoomId(queueItemId),
      move.direction,
      move.expectedRevision,
    );
  }
}
