import { Injectable } from '@nestjs/common';
import { sign } from 'node:crypto';
import { FcmConfigService } from './fcm-config.service.js';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const MESSAGING_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

@Injectable()
export class FcmOAuthService {
  private cached: { token: string; expiresAt: number } | null = null;
  private pending: Promise<string> | null = null;

  constructor(private readonly config: FcmConfigService) {}

  invalidate(): void { this.cached = null; }

  async accessToken(): Promise<string> {
    if (this.cached && this.cached.expiresAt > Date.now() + 60_000) return this.cached.token;
    if (!this.pending) {
      this.pending = this.refresh().finally(() => { this.pending = null; });
    }
    return this.pending;
  }

  private async refresh(): Promise<string> {
    const credentials = this.config.get();
    if (!credentials) throw new Error('FCM is disabled');
    const now = Math.floor(Date.now() / 1000);
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const input = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({
      iss: credentials.clientEmail, scope: MESSAGING_SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600,
    });
    const assertion = input + '.' + sign('RSA-SHA256', Buffer.from(input), credentials.privateKey).toString('base64url');
    const response = await fetch(TOKEN_URL, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10_000),
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    if (!response.ok) throw new Error('FCM authorization failed');
    const data: unknown = await response.json();
    if (!data || typeof data !== 'object' || !('access_token' in data) || typeof data.access_token !== 'string' ||
        !('expires_in' in data) || typeof data.expires_in !== 'number' || data.expires_in < 60 || data.expires_in > 3600) {
      throw new Error('FCM authorization response is invalid');
    }
    this.cached = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
    return this.cached.token;
  }
}
