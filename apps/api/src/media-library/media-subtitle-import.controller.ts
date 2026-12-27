import { BadRequestException, Body, Controller, Header, HttpCode, HttpStatus, Param, Post, Query, Req } from '@nestjs/common';
import { readSubtitleSearchDownloadRequest } from '../../../../packages/contracts/subtitle-search.js';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader } from '../auth/session-http.js';
import { importedSubtitleInput } from '../subtitle-search/imported-subtitle.js';
import { OpenSubtitlesDownloadService } from '../subtitle-search/opensubtitles-download.service.js';
import {
  assertSubtitleMutationOrigin, readSubtitleRouteId, rejectSubtitleRouteQuery, requireSubtitleJson, type SubtitleRequest,
} from './media-subtitle-http.js';
import { MediaSubtitlesService } from './media-subtitles.service.js';

@Controller('media-library')
export class MediaSubtitleImportController {
  constructor(private readonly auth: AuthService, private readonly subtitles: MediaSubtitlesService,
    private readonly downloads: OpenSubtitlesDownloadService) {}

  @Post(':assetId/subtitles/import')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async import(@Param('assetId') rawAssetId: string, @Body() body: unknown,
    @Query() query: unknown, @Req() request: SubtitleRequest) {
    assertSubtitleMutationOrigin(request);
    rejectSubtitleRouteQuery(query, 'media-library');
    requireSubtitleJson(request);
    const input = readSubtitleSearchDownloadRequest(body);
    if (!input) throw new BadRequestException('Invalid subtitle download request.');
    const user = await this.auth.currentUser(sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()));
    const assetId = readSubtitleRouteId(rawAssetId, 'Media identifier');
    const language = this.downloads.selectionLanguage(user.id, input);
    await this.subtitles.assertImportEligible(user.id, assetId, language);
    const download = await this.downloads.download(user.id, input);
    return this.subtitles.create(user.id, assetId, importedSubtitleInput(download));
  }
}
