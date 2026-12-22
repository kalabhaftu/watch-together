import { Injectable } from '@nestjs/common';
import { createECDH } from 'node:crypto';
import type { RequestOptions } from 'web-push';
import type { NotificationPushConfiguration } from '../../../../packages/contracts/notification-push.js';

export type VapidDetails = NonNullable<RequestOptions['vapidDetails']>;

const PUBLIC_KEY_PATTERN = /^[A-Za-z0-9_-]{80,100}$/;
const PRIVATE_KEY_PATTERN = /^[A-Za-z0-9_-]{40,50}$/;

@Injectable()
export class NotificationPushConfigService {
  private readonly vapidDetails: VapidDetails | null;

  constructor() {
    const subject = process.env.VAPID_SUBJECT?.trim() ?? '';
    const publicKey = process.env.VAPID_PUBLIC_KEY?.trim() ?? '';
    const privateKey = process.env.VAPID_PRIVATE_KEY?.trim() ?? '';
    // A subject explicitly opts the optional push provider in. Keys alone must
    // not prevent rooms and accounts from starting when push is not configured.
    if (!subject) {
      this.vapidDetails = null;
      return;
    }
    if (!publicKey || !privateKey || !PUBLIC_KEY_PATTERN.test(publicKey) || !PRIVATE_KEY_PATTERN.test(privateKey)) {
      throw new Error('Web Push VAPID configuration is incomplete or invalid.');
    }
    if (!isValidVapidSubject(subject)) throw new Error('VAPID_SUBJECT must be an HTTPS URL or mailto URI.');
    if (!vapidKeysMatch(publicKey, privateKey)) throw new Error('The Web Push VAPID public and private keys do not match.');

    this.vapidDetails = { subject, publicKey, privateKey };
  }

  publicConfiguration(): NotificationPushConfiguration {
    return this.vapidDetails
      ? { enabled: true, applicationServerKey: this.vapidDetails.publicKey }
      : { enabled: false, applicationServerKey: null };
  }

  getVapidDetails(): VapidDetails | null {
    return this.vapidDetails;
  }
}

function vapidKeysMatch(publicKey: string, privateKey: string): boolean {
  try {
    const ecdh = createECDH('prime256v1');
    ecdh.setPrivateKey(Buffer.from(privateKey, 'base64url'));
    return ecdh.getPublicKey(undefined, 'uncompressed').toString('base64url') === publicKey;
  } catch {
    return false;
  }
}

function isValidVapidSubject(value: string): boolean {
  if (value.length > 256 || /[\u0000-\u0020]/.test(value)) return false;
  try {
    const parsed = new URL(value);
    if (parsed.protocol === 'https:') {
      const hostname = parsed.hostname.toLowerCase();
      return Boolean(hostname) && !isLocalVapidHost(hostname);
    }
    if (parsed.protocol === 'mailto:') {
      return /^[^@\s]+@[^@\s.]+(?:\.[^@\s.]+)+$/.test(parsed.pathname);
    }
    return false;
  } catch {
    return false;
  }
}

function isLocalVapidHost(hostname: string): boolean {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.includes(':') ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)
  ) return true;
  return false;
}
