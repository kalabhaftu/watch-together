import { BadRequestException, Body, Controller, Get, Header, HttpCode, HttpStatus, Post, Query, Req } from '@nestjs/common';
import { readSubtitleSearchDownloadRequest, readSubtitleSearchQuery } from '../../../../packages/contracts/subtitle-search.js';
import { AuthService } from '../auth/auth.service.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { requireSubtitleJson, type SubtitleRequest } from '../media-library/media-subtitle-http.js';
import { OpenSubtitlesSearchService } from './opensubtitles-search.service.js';
import { OpenSubtitlesDownloadService } from './opensubtitles-download.service.js';

@Controller('subtitle-search')
export class SubtitleSearchController {
  constructor(private readonly auth: AuthService, private readonly searchService: OpenSubtitlesSearchService,
    private readonly downloadService: OpenSubtitlesDownloadService) {}

  @Get()
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async search(@Query() query: unknown, @Req() request: SessionRequest) {
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readSubtitleSearchQuery(query);
    if (!input) throw new BadRequestException('Provide a search query, language code and page from 1 to 5.');
    return this.searchService.search(user.id, input);
  }

  @Post('download')
  @HttpCode(HttpStatus.OK)
  @Header('Cache-Control', 'private, no-store, max-age=0')
  async download(@Body() body: unknown, @Query() query: unknown, @Req() request: SubtitleRequest) {
    assertAllowedBrowserOrigin(request);
    requireSubtitleJson(request);
    if (typeof query !== 'object' || query === null || Array.isArray(query) || Object.keys(query).length) {
      throw new BadRequestException('Subtitle download does not accept query parameters.');
    }
    const user = await this.auth.currentUser(
      sessionFromCookieHeader(request.headers.cookie, this.auth.getSessionCookieName()),
    );
    const input = readSubtitleSearchDownloadRequest(body);
    if (!input) throw new BadRequestException('Invalid subtitle download request.');
    return this.downloadService.download(user.id, input);
  }
}
