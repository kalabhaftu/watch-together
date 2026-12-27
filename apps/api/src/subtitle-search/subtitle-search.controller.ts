import { BadRequestException, Controller, Get, Header, Query, Req } from '@nestjs/common';
import { readSubtitleSearchQuery } from '../../../../packages/contracts/subtitle-search.js';
import { AuthService } from '../auth/auth.service.js';
import { sessionFromCookieHeader, type SessionRequest } from '../auth/session-http.js';
import { OpenSubtitlesSearchService } from './opensubtitles-search.service.js';

@Controller('subtitle-search')
export class SubtitleSearchController {
  constructor(private readonly auth: AuthService, private readonly searchService: OpenSubtitlesSearchService) {}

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
}
