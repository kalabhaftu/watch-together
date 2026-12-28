import { Injectable } from '@nestjs/common';
import { FcmConfigService } from './fcm-config.service.js';
import { FcmOAuthService } from './fcm-oauth.service.js';

export type FcmSendResult =
  | { outcome: 'sent' | 'unregistered' | 'rejected' }
  | { outcome: 'retry'; retryAfterMs: number };

@Injectable()
export class FcmTransportService {
  constructor(private readonly config: FcmConfigService, private readonly oauth: FcmOAuthService) {}

  async send(token: string): Promise<FcmSendResult> {
    const credentials = this.config.get();
    if (!credentials) return { outcome: 'retry', retryAfterMs: 60_000 };
    try {
      const accessToken = await this.oauth.accessToken();
      const response = await fetch('https://fcm.googleapis.com/v1/projects/' + credentials.projectId + '/messages:send', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
        headers: { authorization: 'Bearer ' + accessToken, 'content-type': 'application/json' },
        // Data-only lets the app check the current account before showing a local alert.
        body: JSON.stringify({ message: {
          token, data: { type: 'notification' }, android: { priority: 'high', ttl: '3600s' },
        } }),
      });
      if (response.ok) return { outcome: 'sent' };
      if (response.status === 401) this.oauth.invalidate();
      const payload: unknown = await response.json().catch(() => null);
      if (isUnregistered(payload)) return { outcome: 'unregistered' };
      if (response.status === 429 || response.status >= 500 || response.status === 401 || response.status === 403) {
        return { outcome: 'retry', retryAfterMs: retryDelay(response.headers.get('retry-after')) };
      }
      return { outcome: 'rejected' };
    } catch {
      return { outcome: 'retry', retryAfterMs: 60_000 };
    }
  }
}

function isUnregistered(value: unknown): boolean {
  if (!value || typeof value !== 'object' || !('error' in value) || !value.error ||
      typeof value.error !== 'object' || !('details' in value.error) || !Array.isArray(value.error.details)) return false;
  return value.error.details.some((detail: unknown) => detail && typeof detail === 'object' &&
    '@type' in detail && detail['@type'] === 'type.googleapis.com/google.firebase.fcm.v1.FcmError' &&
    'errorCode' in detail && detail.errorCode === 'UNREGISTERED');
}

function retryDelay(value: string | null): number {
  if (!value) return 60_000;
  const seconds = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - Date.now()) / 1000;
  return Number.isFinite(seconds) ? Math.min(3_600_000, Math.max(60_000, seconds * 1000)) : 60_000;
}
