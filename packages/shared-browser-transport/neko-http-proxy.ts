import { createHash } from 'node:crypto';
import { request as httpRequest, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { isNekoOperation, nekoProxyHeaders } from './neko-operations.js';

const MAX_REQUEST = 16 * 1024;
const MAX_RESPONSE = 32 * 1024;
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

function reject(response: ServerResponse | Duplex): void {
  if ('writeHead' in response) {
    if (!response.headersSent) response.writeHead(502, { 'cache-control': 'no-store' });
    response.end();
  } else if (!response.destroyed) response.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
}

async function body(request: IncomingMessage): Promise<Buffer | undefined> {
  const length = request.headers['content-length'];
  if (length === undefined) {
    if (request.method === 'POST') throw new Error('Missing body.');
    return undefined;
  }
  if (!/^\d+$/u.test(length) || Number(length) > MAX_REQUEST ||
      (request.method !== 'POST' && Number(length) !== 0)) throw new Error('Invalid body.');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const value = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += value.length;
    if (size > Number(length)) throw new Error('Invalid body.');
    chunks.push(value);
  }
  if (size !== Number(length)) throw new Error('Invalid body.');
  return Buffer.concat(chunks);
}

/** Forward only the Neko operations used by the gateway to a fixed HTTP origin. */
export async function proxyNekoHttp(request: IncomingMessage, response: ServerResponse, origin: URL, token?: string): Promise<void> {
  if (origin.protocol !== 'http:' || !isNekoOperation(request.method, request.url)) { reject(response); return; }
  const headers = nekoProxyHeaders(request, origin, token);
  if (!headers) { reject(response); return; }
  delete headers.connection; delete headers.upgrade;
  delete headers['sec-websocket-key']; delete headers['sec-websocket-version'];
  try {
    const data = await body(request);
    const upstream = httpRequest(new URL(request.url!, origin), { method: request.method, headers, agent: false, timeout: 10_000 }, (incoming) => {
      const chunks: Buffer[] = [];
      let size = 0;
      incoming.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > MAX_RESPONSE) { incoming.destroy(); reject(response); return; }
        chunks.push(chunk);
      });
      incoming.on('error', () => reject(response));
      incoming.on('end', () => {
        if (response.destroyed || response.writableEnded) return;
        const status = incoming.statusCode ?? 502;
        if (status >= 300 && status < 400) { reject(response); return; }
        const outgoing: Record<string, string | string[]> = { 'cache-control': 'no-store', 'content-length': String(size) };
        for (const name of ['content-type', 'set-cookie']) {
          const values = incoming.headersDistinct[name];
          if (values) outgoing[name] = name === 'set-cookie' ? values : values[0]!;
        }
        response.writeHead(status, outgoing); response.end(Buffer.concat(chunks, size));
      });
    });
    upstream.on('timeout', () => upstream.destroy());
    upstream.on('error', () => reject(response));
    response.on('close', () => upstream.destroy());
    upstream.end(data);
  } catch { reject(response); }
}

/** Tunnel a single fixed WebSocket endpoint; the caller owns revocation of sockets. */
export function proxyNekoUpgrade(request: IncomingMessage, socket: Duplex, head: Buffer, origin: URL,
  tunnels: Set<Duplex>, token?: string): void {
  const headers = nekoProxyHeaders(request, origin, token);
  const key = headers?.['sec-websocket-key'];
  if (origin.protocol !== 'http:' || !isNekoOperation(request.method, request.url, true) || !headers ||
      headers.upgrade?.toLowerCase() !== 'websocket' || !headers.connection?.toLowerCase().split(',').map(s => s.trim()).includes('upgrade') ||
      headers['sec-websocket-version'] !== '13' || !key || !/^[A-Za-z0-9+/]{22}==$/u.test(key)) { reject(socket); return; }
  const accept = createHash('sha1').update(key + WS_GUID, 'ascii').digest('base64');
  const upstream = httpRequest(new URL('/api/ws', origin), { method: 'GET', headers, agent: false, timeout: 10_000 });
  const close = () => { upstream.destroy(); socket.destroy(); };
  socket.on('error', close); socket.on('close', close);
  upstream.on('timeout', () => upstream.destroy());
  upstream.on('error', () => reject(socket));
  upstream.on('response', (response) => { response.resume(); reject(socket); });
  upstream.on('upgrade', (response, peer, peerHead) => {
    const h = response.headersDistinct;
    if (response.statusCode !== 101 || h.upgrade?.length !== 1 || h.upgrade[0]?.toLowerCase() !== 'websocket' ||
        h['sec-websocket-accept']?.length !== 1 || h['sec-websocket-accept'][0] !== accept ||
        h['sec-websocket-extensions'] || h['sec-websocket-protocol'] || h.location || socket.destroyed) {
      peer.destroy(); reject(socket); return;
    }
    tunnels.add(socket); tunnels.add(peer);
    const end = () => { tunnels.delete(socket); tunnels.delete(peer); socket.destroy(); peer.destroy(); };
    socket.on('close', end); peer.on('close', end); peer.on('error', end);
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
    if (peerHead.length) socket.write(peerHead);
    if (head.length) peer.write(head);
    socket.pipe(peer); peer.pipe(socket);
  });
  upstream.end();
}
