import { ServiceUnavailableException } from '@nestjs/common';
import type { SessionRequest } from '../auth/session-http.js';

// Call after assertAllowedBrowserOrigin. Native clients do not send Origin.
export function roomMediaShareOrigin(request: SessionRequest): string {
  if (typeof request.headers.origin === 'string') return request.headers.origin;

  try {
    const url = new URL(process.env.WEB_URL ?? '');
    const localDevelopment = process.env.NODE_ENV === 'development' &&
      url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol === 'https:' || localDevelopment) && !url.username && !url.password && !url.search && !url.hash) {
      return url.origin;
    }
  } catch {
    // A missing or invalid public Web URL cannot be used for shared playback links.
  }
  throw new ServiceUnavailableException('Room media sharing is not configured.');
}
