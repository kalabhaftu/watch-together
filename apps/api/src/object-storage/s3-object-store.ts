import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { AwsClient } from 'aws4fetch';
import { s3ObjectStoreConfig, type S3ObjectStoreConfig } from './s3-object-store-config.js';
import { readS3ListResponse, type S3ListedObject } from './s3-list-response.js';

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const MAX_LIST_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_LIST_OBJECTS = 100_000;

function assertKey(key: string, prefix = false): void {
  if (!key || key.length > 1024 || !/^[A-Za-z0-9._/-]+$/.test(key) || key.startsWith('/') ||
    key.includes('//') || key.split('/').some((part) => part === '.' || part === '..') ||
    (!prefix && key.endsWith('/'))) throw new Error('S3_OBJECT_KEY_INVALID');
}

async function boundedText(response: Response): Promise<string> {
  if (!response.body) throw new Error('S3_LIST_INVALID');
  const reader = response.body.getReader();
  const chunks: Buffer[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_LIST_RESPONSE_BYTES) throw new Error('S3_LIST_INVALID');
      chunks.push(Buffer.from(value));
    }
    return Buffer.concat(chunks).toString('utf8');
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

/** Private path-style S3 access. All keys are constructed by the application. */
export class S3ObjectStore {
  private readonly signer: AwsClient;

  private constructor(private readonly config: S3ObjectStoreConfig) {
    this.signer = new AwsClient({ accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey,
      sessionToken: config.sessionToken, service: 's3', region: config.region, retries: 0 });
  }

  static fromEnvironment(): S3ObjectStore | null {
    const config = s3ObjectStoreConfig(process.env);
    return config ? new S3ObjectStore(config) : null;
  }

  async put(key: string, body: Readable, size: number, sha256: string, ifAbsent = false): Promise<void> {
    assertKey(key);
    if (!Number.isSafeInteger(size) || size < 0 || !/^[a-f0-9]{64}$/.test(sha256)) throw new Error('S3_OBJECT_METADATA_INVALID');
    const headers = new Headers({ 'content-length': String(size), 'x-amz-content-sha256': sha256 });
    if (ifAbsent) headers.set('if-none-match', '*');
    const stream = Readable.toWeb(body) as unknown as ReadableStream<Uint8Array>;
    try {
      const init = { method: 'PUT', headers, body: stream, duplex: 'half' as const };
      const response = await this.request(this.url(key), init);
      await response.body?.cancel();
    } catch {
      body.destroy();
      throw new Error('S3_OBJECT_WRITE_FAILED');
    }
  }

  async open(key: string): Promise<{ stream: Readable; size: number }> {
    assertKey(key);
    const response = await this.request(this.url(key), { method: 'GET', headers: { 'x-amz-content-sha256': EMPTY_SHA256 } });
    const sizeText = response.headers.get('content-length');
    const size = sizeText !== null && /^\d+$/.test(sizeText) ? Number(sizeText) : NaN;
    if (!response.body || !Number.isSafeInteger(size) || size < 0) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error('S3_OBJECT_METADATA_INVALID');
    }
    return { stream: Readable.fromWeb(response.body as unknown as NodeReadableStream<Uint8Array>), size };
  }

  async remove(key: string): Promise<void> {
    assertKey(key);
    const response = await this.request(this.url(key), { method: 'DELETE', headers: { 'x-amz-content-sha256': EMPTY_SHA256 } });
    await response.body?.cancel();
  }

  async list(prefix: string): Promise<S3ListedObject[]> {
    assertKey(prefix, true);
    const objects: S3ListedObject[] = [];
    let token: string | null = null;
    const seen = new Set<string>();
    do {
      const url = this.url();
      url.searchParams.set('list-type', '2');
      url.searchParams.set('encoding-type', 'url');
      url.searchParams.set('prefix', prefix);
      if (token) url.searchParams.set('continuation-token', token);
      const response = await this.request(url, { method: 'GET', headers: { 'x-amz-content-sha256': EMPTY_SHA256 } });
      const page = readS3ListResponse(await boundedText(response));
      if (page.objects.some((object) => !object.key.startsWith(prefix)) || objects.length + page.objects.length > MAX_LIST_OBJECTS ||
        (page.next && seen.has(page.next))) throw new Error('S3_LIST_INVALID');
      objects.push(...page.objects);
      token = page.next;
      if (token) seen.add(token);
    } while (token);
    return objects;
  }

  private url(key?: string): URL {
    return new URL(`/${this.config.bucket}${key ? `/${key}` : ''}`, this.config.endpoint);
  }

  private async request(url: URL, init: RequestInit & { duplex?: 'half' }): Promise<Response> {
    try {
      const signed = await this.signer.sign(url, init);
      const response = await fetch(signed, { redirect: 'error', signal: AbortSignal.timeout(300_000) });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new Error('S3_OBJECT_REQUEST_FAILED');
      }
      return response;
    } catch {
      throw new Error('S3_OBJECT_REQUEST_FAILED');
    }
  }
}
