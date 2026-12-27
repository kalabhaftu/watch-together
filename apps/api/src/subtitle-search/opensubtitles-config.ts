import { ServiceUnavailableException } from '@nestjs/common';

export function openSubtitlesApiKey(): string {
  const key = process.env.OPENSUBTITLES_API_KEY?.trim();
  if (!key || key.length > 256 || /[\u0000-\u0020\u007f]/u.test(key)) {
    throw new ServiceUnavailableException('Subtitle search is not configured.');
  }
  return key;
}

export function openSubtitlesHeaders(key: string): Record<string, string> {
  return { 'Api-Key': key, 'User-Agent': 'WatchParty v1.0', Accept: 'application/json' };
}
