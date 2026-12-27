import { BadRequestException, HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import {
  readSubtitleSearchDownloadResponse, type SubtitleSearchDownloadRequest,
} from '../../../../packages/contracts/subtitle-search.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { openSubtitlesApiKey, openSubtitlesHeaders } from './opensubtitles-config.js';
import { downloadOpenSubtitlesFile, openSubtitlesDownloadUrl } from './opensubtitles-download-file.js';
import { readOpenSubtitlesJson } from './opensubtitles-response.js';
import { readSubtitleDownloadTicket, subtitleSigningKey } from './subtitle-download-ticket.js';

@Injectable()
export class OpenSubtitlesDownloadService {
  constructor(private readonly limiter: AuthRateLimiter) {}

  selectionLanguage(userId: string, input: SubtitleSearchDownloadRequest): string {
    const signingKey = subtitleSigningKey();
    if (!signingKey) throw new ServiceUnavailableException('Subtitle downloads are not configured.');
    const language = readSubtitleDownloadTicket(signingKey, userId, input.fileId, input.token);
    if (!language) throw new BadRequestException('This subtitle selection expired. Search again.');
    return language;
  }

  async download(userId: string, input: SubtitleSearchDownloadRequest) {
    const apiKey = openSubtitlesApiKey();
    const language = this.selectionLanguage(userId, input);

    await this.limiter.consumeShared('subtitle-download-user', userId, 3, 60 * 60_000);
    await this.limiter.consumeShared('subtitle-download-ticket', input.token, 1, 10 * 60_000);
    await this.limiter.consumeShared('subtitle-download-budget', 'global', 20, 24 * 60 * 60_000);
    await this.limiter.consumeShared('subtitle-search-provider', 'global', 15, 10_000);

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch('https://api.opensubtitles.com/api/v1/download', {
        method: 'POST', redirect: 'error', credentials: 'omit', cache: 'no-store', signal: controller.signal,
        headers: { ...openSubtitlesHeaders(apiKey), 'Content-Type': 'application/json' },
        body: JSON.stringify({ file_id: input.fileId, sub_format: 'srt' }),
      });
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status === 429) throw new HttpException('Subtitle downloads are busy. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
        throw new ServiceUnavailableException('The subtitle provider could not issue a download.');
      }
      const payload = await readOpenSubtitlesJson(response);
      const link = typeof payload === 'object' && payload !== null && 'link' in payload
        ? openSubtitlesDownloadUrl(payload.link) : null;
      if (!link) throw new ServiceUnavailableException('The subtitle provider returned an unsupported download link.');
      const content = await downloadOpenSubtitlesFile(link, controller.signal);
      const result = readSubtitleSearchDownloadResponse({
        fileId: input.fileId, fileName: `subtitle-${input.fileId}.vtt`, language, content,
      });
      if (!result) throw new ServiceUnavailableException('The subtitle could not be validated.');
      return result;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new ServiceUnavailableException('Subtitle download is temporarily unavailable.');
    } finally { clearTimeout(timeout); }
  }
}
