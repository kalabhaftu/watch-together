import { Readable } from 'node:stream';
import type { ReadableStream as NodeReadableStream } from 'node:stream/web';
import { s3ObjectStoreConfig, type S3ObjectStoreConfig } from './s3-object-store-config.js';
import { readS3ListResponse, type S3ListedObject } from './s3-list-response.js';

const EMPTY_SHA256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const MAX_LIST_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_LIST_OBJECTS = 100_000;

type RequestSigner = { sign(url: URL, init: RequestInit & {
  duplex?: 'half'; aws?: { signQuery?: boolean; datetime?: string };
}): Promise<Request> };
type SignerConstructor = new (options: {
  accessKeyId: string; secretAccessKey: string; sessionToken?: string; service: string; region: string; retries: number;
}) => RequestSigner;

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
  private constructor(private readonly config: S3ObjectStoreConfig, private readonly signer: RequestSigner) {}

  static fromEnvironment(Signer: SignerConstructor): S3ObjectStore | null {
    const config = s3ObjectStoreConfig(process.env);
    return config ? new S3ObjectStore(config, new Signer({ accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey, sessionToken: config.sessionToken,
      service: 's3', region: config.region, retries: 0 })) : null;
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
    const response = await this.request(this.url(key), { method: 'GET', headers: { 'x-amz-content-sha256': EMPTY_SHA256 } }, true);
    const sizeText = response.headers.get('content-length');
    const size = sizeText !== null && /^\d+$/.test(sizeText) ? Number(sizeText) : NaN;
    if (!response.body || !Number.isSafeInteger(size) || size < 0) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error('S3_OBJECT_METADATA_INVALID');
    }
    return { stream: Readable.fromWeb(response.body as unknown as NodeReadableStream<Uint8Array>), size };
  }

  async head(key: string): Promise<number> {
    assertKey(key);
    const response = await this.request(this.url(key), { method: 'HEAD', headers: { 'x-amz-content-sha256': EMPTY_SHA256 } });
    return readContentLength(response);
  }

  /** Generate a private, attachment-only GET URL. Signing never contacts the provider. */
  async signDownload(key: string, fileName: string, ttlSeconds: number, now: Date): Promise<string> {
    assertKey(key);
    if (!this.supportsDirectDownload || !Number.isInteger(ttlSeconds) || ttlSeconds < 1 || ttlSeconds > 60 || !Number.isFinite(now.getTime()) ||
      !fileName || fileName.length > 180 || /[\u0000-\u001f\u007f-\u009f/\\]/u.test(fileName)) {
      throw new Error('S3_DOWNLOAD_METADATA_INVALID');
    }
    const filename = encodeURIComponent(fileName).replace(/[!'()*]/g, (character) =>
      `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
    const url = this.url(key);
    url.searchParams.set('response-content-disposition', `attachment; filename*=UTF-8''${filename}`);
    url.searchParams.set('response-content-type', 'application/octet-stream');
    url.searchParams.set('X-Amz-Expires', String(ttlSeconds));
    const datetime = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    try {
      const signed = await this.signer.sign(url, { method: 'GET', aws: { signQuery: true, datetime } });
      const result = new URL(signed.url);
      if (result.origin !== this.config.endpoint.origin || result.pathname !== url.pathname) {
        throw new Error('S3_DOWNLOAD_SIGNING_FAILED');
      }
      return result.href;
    } catch { throw new Error('S3_DOWNLOAD_SIGNING_FAILED'); }
  }

  /** Session tokens would be embedded in a presigned URL, so keep those requests behind the API. */
  get supportsDirectDownload(): boolean { return !this.config.sessionToken; }

  async openRange(key: string, range: { start: number; end: number }): Promise<{ stream: Readable; size: number }> {
    assertKey(key);
    if (!Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) || range.start < 0 || range.end < range.start) {
      throw new Error('S3_OBJECT_RANGE_INVALID');
    }
    const response = await this.request(this.url(key), { method: 'GET', headers: {
      'x-amz-content-sha256': EMPTY_SHA256, range: `bytes=${range.start}-${range.end}`,
    } }, true);
    const size = readContentLength(response);
    const contentRange = response.headers.get('content-range');
    const match = contentRange && /^bytes (\d+)-(\d+)\/(\d+)$/.exec(contentRange);
    if (response.status !== 206 || !response.body || !match || Number(match[1]) !== range.start ||
      Number(match[2]) !== range.end || size !== range.end - range.start + 1 || Number(match[3]) <= range.end) {
      await response.body?.cancel().catch(() => undefined);
      throw new Error('S3_OBJECT_RANGE_INVALID');
    }
    return { stream: Readable.fromWeb(response.body as unknown as NodeReadableStream<Uint8Array>), size };
  }

  async remove(key: string): Promise<void> {
    assertKey(key);
    const response = await this.request(this.url(key), { method: 'DELETE', headers: { 'x-amz-content-sha256': EMPTY_SHA256 } });
    await response.body?.cancel();
  }

  async list(prefix: string): Promise<S3ListedObject[]> {
    const objects: S3ListedObject[] = [];
    for await (const object of this.iterate(prefix)) {
      if (objects.length >= MAX_LIST_OBJECTS) throw new Error('S3_LIST_INVALID');
      objects.push(object);
    }
    return objects;
  }

  async *iterate(prefix: string): AsyncGenerator<S3ListedObject> {
    assertKey(prefix, true);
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
      if (page.objects.some((object) => !object.key.startsWith(prefix)) ||
        (page.next && (seen.has(page.next) || seen.size >= MAX_LIST_OBJECTS))) throw new Error('S3_LIST_INVALID');
      for (const object of page.objects) yield object;
      token = page.next;
      if (token) seen.add(token);
    } while (token);
  }

  private url(key?: string): URL {
    return new URL(`/${this.config.bucket}${key ? `/${key}` : ''}`, this.config.endpoint);
  }

  private async request(url: URL, init: RequestInit & { duplex?: 'half' }, streamingResponse = false): Promise<Response> {
    const controller = new AbortController();
    const timeout = streamingResponse ? setTimeout(() => controller.abort(), 30_000) : undefined;
    try {
      const signed = await this.signer.sign(url, init);
      const response = await fetch(signed, { redirect: 'error', signal: streamingResponse ? controller.signal :
        AbortSignal.timeout(init.method === 'PUT' ? 1_800_000 : 300_000) });
      if (!response.ok) {
        await response.body?.cancel().catch(() => undefined);
        throw new Error('S3_OBJECT_REQUEST_FAILED');
      }
      return response;
    } catch {
      throw new Error('S3_OBJECT_REQUEST_FAILED');
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }
}

function readContentLength(response: Response): number {
  const value = response.headers.get('content-length');
  const size = value !== null && /^\d+$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(size) || size < 0) throw new Error('S3_OBJECT_METADATA_INVALID');
  return size;
}
