import { BadRequestException, Body, Controller, Delete, HttpCode, HttpStatus, Param, Req } from '@nestjs/common';
import { readRoomDeletionRequest } from '../../../../packages/contracts/room-deletion.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { RoomDeletionService } from './room-deletion.service.js';
import { roomId } from './room-route-input.js';

@Controller('rooms')
export class RoomDeletionController {
  constructor(private readonly auth: AuthService, private readonly deletion: RoomDeletionService) {}

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id') id: string, @Body() body: unknown, @Req() request: SessionRequest): Promise<void> {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    if (!readRoomDeletionRequest(body)) throw new BadRequestException('Type DELETE to confirm room deletion.');
    await this.deletion.delete(roomId(id), user.id);
  }
}
