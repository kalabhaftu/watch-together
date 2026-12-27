import { HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import type { SubtitleSearchRequest } from '../../../../packages/contracts/subtitle-search.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { readOpenSubtitlesJson, readOpenSubtitlesSearchResponse } from './opensubtitles-response.js';
import { openSubtitlesApiKey, openSubtitlesHeaders } from './opensubtitles-config.js';
import { issueSubtitleDownloadTicket, subtitleSigningKey } from './subtitle-download-ticket.js';

@Injectable()
export class OpenSubtitlesSearchService {
  constructor(private readonly limiter: AuthRateLimiter) {}

  async search(userId: string, input: SubtitleSearchRequest) {
    const key = openSubtitlesApiKey();
    await this.limiter.consumeShared('subtitle-search-user', userId, 20, 60_000);
    await this.limiter.consumeShared('subtitle-search-provider', 'global', 15, 10_000);
    const url = new URL('https://api.opensubtitles.com/api/v1/subtitles');
    url.searchParams.set('languages', input.language);
    url.searchParams.set('page', String(input.page));
    url.searchParams.set('query', input.query.toLowerCase());
    url.searchParams.sort();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8_000);
    try {
      const response = await fetch(url, {
        method: 'GET', redirect: 'error', cache: 'no-store', signal: controller.signal,
        headers: openSubtitlesHeaders(key),
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 429) throw new HttpException('Subtitle search is busy. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
        throw new ServiceUnavailableException('Subtitle search is temporarily unavailable.');
      }
      const result = readOpenSubtitlesSearchResponse(await readOpenSubtitlesJson(response), input.page);
      if (!result) throw new Error('Invalid provider response.');
      const signingKey = subtitleSigningKey();
      if (signingKey) {
        for (const item of result.items) {
          if (item.files.length === 1 && item.files[0]!.part === 1) {
            item.downloadToken = issueSubtitleDownloadTicket(signingKey, userId, item.files[0]!.id, item.language);
          }
        }
      }
      return result;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new ServiceUnavailableException('Subtitle search is temporarily unavailable.');
    } finally { clearTimeout(timeout); }
  }
}
