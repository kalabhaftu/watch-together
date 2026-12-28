import { Injectable, Logger } from '@nestjs/common';
import { createPrivateKey, type KeyObject } from 'node:crypto';
import { openSync, closeSync, fstatSync, readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';

export type FcmCredentials = { projectId: string; clientEmail: string; privateKey: KeyObject; encryptionKey: Buffer };

function readCredentials(): FcmCredentials | null {
  const file = process.env.FCM_SERVICE_ACCOUNT_FILE?.trim();
  const key = process.env.FCM_TOKEN_ENCRYPTION_KEY?.trim();
  if (!file && !key) return null;
  if (!file || !isAbsolute(file) || !key || !/^[A-Za-z0-9_-]{43}$/.test(key)) throw new Error('Invalid FCM configuration');
  const encryptionKey = Buffer.from(key, 'base64url');
  if (encryptionKey.length !== 32 || encryptionKey.toString('base64url') !== key) throw new Error('Invalid FCM configuration');
  const fd = openSync(file, 'r');
  let contents: string;
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.size > 32_768) throw new Error('Invalid FCM configuration');
    contents = readFileSync(fd, 'utf8');
  } finally {
    closeSync(fd);
  }
  const account: unknown = JSON.parse(contents);
  if (!account || typeof account !== 'object' || !('type' in account) || account.type !== 'service_account' ||
      !('project_id' in account) || typeof account.project_id !== 'string' || !/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(account.project_id) ||
      !('client_email' in account) || typeof account.client_email !== 'string' ||
      !/^[a-z0-9._-]+@[a-z0-9.-]+\.gserviceaccount\.com$/i.test(account.client_email) ||
      !('private_key' in account) || typeof account.private_key !== 'string') throw new Error('Invalid FCM configuration');
  const privateKey = createPrivateKey(account.private_key);
  if (privateKey.asymmetricKeyType !== 'rsa') throw new Error('Invalid FCM configuration');
  return { projectId: account.project_id, clientEmail: account.client_email, privateKey, encryptionKey };
}

@Injectable()
export class FcmConfigService {
  private readonly logger = new Logger(FcmConfigService.name);
  private readonly credentials: FcmCredentials | null;

  constructor() {
    try {
      this.credentials = readCredentials();
    } catch {
      this.credentials = null;
      this.logger.warn('FCM configuration is invalid; Android push delivery is disabled.');
    }
  }

  get(): FcmCredentials | null { return this.credentials; }
  enabled(): boolean { return this.credentials !== null; }
}
