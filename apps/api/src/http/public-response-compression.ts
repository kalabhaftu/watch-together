import type { FastifyAdapter } from '@nestjs/platform-fastify';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';

const gzipAsync = promisify(gzip);
const MINIMUM_BYTES = 1_024;

// Only compress public, credential-independent responses. Private responses can
// combine secrets and reflected input, which makes compression unsafe.
const PUBLIC_ROUTES = new Set(['/openapi.json']);

function acceptsGzip(header: string | undefined): boolean {
  if (!header) return false;
  const qualities = new Map<string, number>();
  for (const entry of header.split(',')) {
    const [coding, ...parameters] = entry.trim().toLowerCase().split(';');
    if (!coding) continue;
    let quality = 1;
    for (const parameter of parameters) {
      const match = /^\s*q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)\s*$/.exec(parameter);
      if (!match) {
        quality = 0;
        break;
      }
      quality = Number(match[1]);
    }
    qualities.set(coding.trim(), quality);
  }
  const gzipQuality = qualities.get('gzip') ?? qualities.get('*') ?? 0;
  return gzipQuality > 0 && gzipQuality >= (qualities.get('identity') ?? 0);
}

export function registerPublicResponseCompression(adapter: FastifyAdapter): void {
  const server = adapter.getInstance();
  let cachedBody: string | null = null;
  let cachedGzip: Promise<Buffer> | null = null;

  server.addHook('onSend', async (request, reply, payload) => {
    if (
      request.method !== 'GET' || !PUBLIC_ROUTES.has(request.routeOptions.url ?? '') ||
      reply.statusCode !== 200 || typeof payload !== 'string' ||
      reply.hasHeader('content-encoding') ||
      !String(reply.getHeader('content-type') ?? '').toLowerCase().startsWith('application/json')
    ) return payload;

    const vary = String(reply.getHeader('vary') ?? '');
    if (!vary.split(',').some((value) => ['*', 'accept-encoding'].includes(value.trim().toLowerCase()))) {
      reply.header('Vary', vary ? `${vary}, Accept-Encoding` : 'Accept-Encoding');
    }
    if (Buffer.byteLength(payload) < MINIMUM_BYTES || !acceptsGzip(request.headers['accept-encoding'])) {
      return payload;
    }

    if (cachedBody !== payload || !cachedGzip) {
      cachedBody = payload;
      cachedGzip = gzipAsync(payload);
    }
    const compression = cachedGzip;
    let compressed: Buffer;
    try {
      compressed = await compression;
    } catch {
      if (cachedGzip === compression) {
        cachedBody = null;
        cachedGzip = null;
      }
      return payload;
    }
    reply.header('Content-Encoding', 'gzip');
    reply.header('Content-Length', compressed.length);
    return compressed;
  });
}
