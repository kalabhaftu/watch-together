import { Body, Controller, Param, Patch, Req } from '@nestjs/common';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { roomFavoriteInput } from './room-favorite-input.js';
import { roomId } from './room-route-input.js';
import { RoomFavoritesService } from './room-favorites.service.js';

@Controller('rooms')
export class RoomFavoritesController {
  constructor(
    private readonly auth: AuthService,
    private readonly favorites: RoomFavoritesService,
  ) {}

  @Patch(':id/favorite')
  async setFavorite(
    @Param('id') id: string,
    @Body() body: unknown,
    @Req() request: SessionRequest,
  ) {
    assertAllowedBrowserOrigin(request);
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const favorite = roomFavoriteInput(body);
    return { room: await this.favorites.setFavorite(roomId(id), user.id, favorite) };
  }
}
