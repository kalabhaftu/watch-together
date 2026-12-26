import { request as httpRequest, type IncomingHttpHeaders } from 'node:http';

const MAX_DOCKER_RESPONSE_BYTES = 1_048_576;
const DOCKER_REQUEST_TIMEOUT_MS = 15_000;

export type DockerEngineReply = {
  status: number;
  headers: IncomingHttpHeaders;
  body: unknown;
};

function unavailable(): Error {
  return new Error('Shared browser worker runtime is unavailable.');
}

export class DockerEngineClient {
  private readonly socketPath: string;
  private readonly timeoutProvider: (() => number) | null;

  constructor(socketPath: string, timeoutProvider?: () => number) {
    this.socketPath = socketPath;
    this.timeoutProvider = timeoutProvider ?? null;
  }

  request(
    method: string,
    path: string,
    payload?: unknown,
    contentType = 'application/json',
    timeoutMs?: number,
    responseFormat: 'json' | 'bytes' = 'json',
  ): Promise<DockerEngineReply> {
    if (!path.startsWith('/v1.45/') || path.includes('..')) return Promise.reject(unavailable());
    let body: Buffer | undefined;
    if (payload !== undefined) {
      try {
        body = Buffer.isBuffer(payload) ? Buffer.from(payload) : Buffer.from(JSON.stringify(payload), 'utf8');
      } catch {
        return Promise.reject(unavailable());
      }
    }

    const boundedTimeout = timeoutMs ?? this.timeoutProvider?.() ?? DOCKER_REQUEST_TIMEOUT_MS;
    if (!Number.isFinite(boundedTimeout) || boundedTimeout < 1) return Promise.reject(unavailable());

    return new Promise((resolve, reject) => {
      let settled = false;
      const fail = () => {
        if (settled) return;
        settled = true;
        reject(unavailable());
      };

      const request = httpRequest({
        socketPath: this.socketPath,
        path,
        method,
        agent: false,
        timeout: Math.max(1, Math.min(DOCKER_REQUEST_TIMEOUT_MS, boundedTimeout)),
        headers: {
          accept: responseFormat === 'bytes' ? 'application/x-tar' : 'application/json',
          ...(body ? { 'content-type': contentType, 'content-length': String(body.byteLength) } : {}),
        },
      }, (response) => {
        const chunks: Buffer[] = [];
        let bytes = 0;
        response.on('data', (chunk: Buffer | string) => {
          const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          bytes += value.byteLength;
          if (bytes > MAX_DOCKER_RESPONSE_BYTES) {
            response.destroy();
            fail();
            return;
          }
          chunks.push(value);
        });
        response.on('error', fail);
        response.on('aborted', fail);
        response.on('end', () => {
          if (settled) return;
          try {
            const bytes = Buffer.concat(chunks);
            const parsed: unknown = responseFormat === 'bytes' ? bytes :
              bytes.length === 0 ? null : JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
            settled = true;
            resolve({ status: response.statusCode ?? 0, headers: response.headers, body: parsed });
          } catch {
            fail();
          }
        });
      });

      request.on('timeout', () => {
        request.destroy();
        fail();
      });
      request.on('error', fail);
      if (body) request.write(body);
      request.end();
    });
  }
}
