import type { IncomingMessage, ServerResponse } from 'node:http';

const MAX_BODY = 12_288;

export function reply(response: ServerResponse, status: number, data: object = {}): void {
  if (response.destroyed || response.writableEnded) return;
  const body = Buffer.from(JSON.stringify(data));
  response.writeHead(status, { 'content-type': 'application/json', 'content-length': body.length,
    'cache-control': 'no-store', 'x-content-type-options': 'nosniff', connection: 'close' });
  response.end(body);
}

export async function readEnrollmentBody(request: IncomingMessage): Promise<Record<string, unknown>> {
  const length = request.headers['content-length'];
  if (!length || !/^\d+$/u.test(length) || Number(length) < 1 || Number(length) > MAX_BODY ||
      request.headers['transfer-encoding'] !== undefined || request.headers['content-type'] !== 'application/json' ||
      request.headers.expect !== undefined) throw new Error('Invalid enrollment request.');
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += bytes.length; if (size > Number(length)) throw new Error('Invalid enrollment request.');
    chunks.push(bytes);
  }
  if (size !== Number(length)) throw new Error('Invalid enrollment request.');
  const raw: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid enrollment request.');
  return raw as Record<string, unknown>;
}
