import { BadRequestException, Body, Controller, Header, HttpCode, HttpStatus, Param, Post, Query, Req } from '@nestjs/common';
import { readSubtitleSearchDownloadRequest } from '../../../../packages/contracts/subtitle-search.js';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader } from '../auth/session-http.js';
import {
  assertSubtitleMutationOrigin, readSubtitleRouteId, rejectSubtitleRouteQuery, requireSubtitleJson, type SubtitleRequest,
} from '../media-library/media-subtitle-http.js';
import { importedSubtitleInput } from '../subtitle-search/imported-subtitle.js';
import { OpenSubtitlesDownloadService } from '../subtitle-search/opensubtitles-download.service.js';
import { RoomQueueSubtitlesService } from './room-queue-subtitles.service.js';

@Controller('room-queue-subtitles')
export class RoomQueueSubtitleImportController {
  constructor(private readonly auth: AuthService, private readonly subtitles: RoomQueueSubtitlesService,
    private readonly downloads: OpenSubtitlesDownloadService) {}

  @Post(':roomId/:itemId/import')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async import(@Param('roomId') rawRoomId: string, @Param('itemId') rawItemId: string,
    @Body() body: unknown, @Query() query: unknown, @Req() request: SubtitleRequest) {
    assertSubtitleMutationOrigin(request);
    rejectSubtitleRouteQuery(query, 'room-media');
    requireSubtitleJson(request);
    const input = readSubtitleSearchDownloadRequest(body);
    if (!input) throw new BadRequestException('Invalid subtitle download request.');
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const roomId = readSubtitleRouteId(rawRoomId, 'Room');
    const itemId = readSubtitleRouteId(rawItemId, 'Queue item');
    const language = this.downloads.selectionLanguage(user.id, input);
    await this.subtitles.assertImportEligible(roomId, itemId, user.id, language);
    const download = await this.downloads.download(user.id, input);
    return this.subtitles.create(roomId, itemId, user.id, importedSubtitleInput(download));
  }
}
