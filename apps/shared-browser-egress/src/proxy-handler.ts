import { request as httpRequest, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http';
import { createConnection, type Socket } from 'node:net';
import { resolvePinnedDestination } from './destination-resolver.js';
import type { EgressConfiguration } from './config.js';
import { isLoopbackAddress } from './ip-policy.js';

const PROXY_HEADERS = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade']);
const SAFE_METHOD = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,32}$/u;

export class ProxyHandler {
  private readonly configuration: EgressConfiguration;
  private activeConnections = 0;

  constructor(configuration: EgressConfiguration) {
    this.configuration = configuration;
  }

  handleRequest(request: IncomingMessage, response: ServerResponse): void {
    if (this.isLocalHealthCheck(request)) {
      response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', connection: 'close' });
      response.end('ok\n');
      return;
    }
    const release = this.acquire();
    if (!release) {
      respond(response, 503, 'Proxy capacity is unavailable.');
      request.resume();
      return;
    }
    void this.forwardHttp(request, response, release);
  }

  handleConnect(request: IncomingMessage, client: Socket, head: Buffer): void {
    client.pause();
    const release = this.acquire();
    if (!release) {
      rejectSocket(client, 503, 'Proxy capacity is unavailable.');
      return;
    }
    void this.tunnel(request, client, head, release);
  }

  handleUpgrade(request: IncomingMessage, client: Socket, head: Buffer): void {
    client.pause();
    const release = this.acquire();
    if (!release) {
      rejectSocket(client, 503, 'Proxy capacity is unavailable.');
      return;
    }
    void this.upgrade(request, client, head, release);
  }

  private async forwardHttp(request: IncomingMessage, response: ServerResponse, release: () => void): Promise<void> {
    try {
      if (hasHeader(request.headers, 'proxy-authorization') || hasHeader(request.headers, 'expect')) {
        request.resume();
        respond(response, 400, 'Proxy request is invalid.');
        release();
        return;
      }
      if (!SAFE_METHOD.test(request.method ?? '') || request.method === 'CONNECT' || request.method === 'TRACE') {
        request.resume();
        respond(response, 405, 'Proxy request is invalid.');
        release();
        return;
      }
      const target = parseHttpTarget(request.url);
      if (!target) {
        request.resume();
        respond(response, 400, 'Proxy request is invalid.');
        release();
        return;
      }
      const destination = await resolvePinnedDestination(
        target.host,
        80,
        this.configuration.resolveTimeoutMs,
      );
      if (response.destroyed) {
        release();
        return;
      }
      const headers = filteredHeaders(request.headers);
      headers.host = target.hostHeader;
      headers.connection = 'close';
      const upstream = httpRequest({
        hostname: destination.address,
        family: destination.family,
        port: destination.port,
        method: request.method,
        path: target.path,
        headers,
        agent: false,
      });
      let gotResponse = false;
      const connectTimer = setTimeout(() => upstream.destroy(new Error('Upstream connect timed out.')), this.configuration.connectTimeoutMs);
      connectTimer.unref();
      upstream.once('socket', (socket) => {
        if (socket.connecting) socket.once('connect', () => clearTimeout(connectTimer));
        else clearTimeout(connectTimer);
        socket.setTimeout(this.configuration.idleTimeoutMs, () => upstream.destroy(new Error('Upstream idle timeout.')));
      });
      upstream.once('response', (upstreamResponse) => {
        gotResponse = true;
        const responseHeaders = filteredHeaders(upstreamResponse.headers);
        responseHeaders.connection = 'close';
        response.writeHead(upstreamResponse.statusCode ?? 502, responseHeaders);
        upstreamResponse.pipe(response);
      });
      upstream.once('error', () => {
        clearTimeout(connectTimer);
        if (!response.headersSent && !response.destroyed) respond(response, 502, 'Destination is unavailable.');
        else response.destroy();
        release();
      });
      response.once('close', () => {
        if (!response.writableEnded) upstream.destroy();
        release();
      });
      upstream.once('close', () => {
        clearTimeout(connectTimer);
        if (!gotResponse && !response.writableEnded && !response.destroyed) {
          respond(response, 502, 'Destination is unavailable.');
        }
        release();
      });
      request.once('aborted', () => upstream.destroy());
      request.pipe(upstream);
    } catch {
      if (!response.destroyed && !response.headersSent) respond(response, 403, 'Destination is unavailable.');
      else response.destroy();
      release();
    }
  }

  private async tunnel(request: IncomingMessage, client: Socket, head: Buffer, release: () => void): Promise<void> {
    let upstream: Socket | null = null;
    try {
      if (hasHeader(request.headers, 'proxy-authorization')) throw new Error('Proxy request is invalid.');
      const target = parseConnectTarget(request.url);
      if (!target) throw new Error('Proxy request is invalid.');
      const destination = await resolvePinnedDestination(target.host, 443, this.configuration.resolveTimeoutMs);
      if (client.destroyed) {
        release();
        return;
      }
      upstream = await connectPinned(destination.address, destination.family, destination.port, this.configuration.connectTimeoutMs);
      client.write('HTTP/1.1 200 Connection Established\r\nProxy-Agent: Watch-Egress\r\n\r\n');
      if (head.length) upstream.write(head);
      this.pipeTunnel(client, upstream, release);
    } catch {
      if (upstream) upstream.destroy();
      rejectSocket(client, 403, 'Destination is unavailable.');
      release();
    }
  }

  private async upgrade(request: IncomingMessage, client: Socket, head: Buffer, release: () => void): Promise<void> {
    let upstream: Socket | null = null;
    try {
      if (
        hasHeader(request.headers, 'proxy-authorization') ||
        !isWebSocketUpgrade(request.headers)
      ) throw new Error('Proxy request is invalid.');
      const target = parseWebSocketTarget(request.url);
      if (!target) throw new Error('Proxy request is invalid.');
      const destination = await resolvePinnedDestination(target.host, 80, this.configuration.resolveTimeoutMs);
      if (client.destroyed) {
        release();
        return;
      }
      upstream = await connectPinned(destination.address, destination.family, destination.port, this.configuration.connectTimeoutMs);
      const headers = filteredHeaders(request.headers);
      headers.host = target.hostHeader;
      headers.connection = 'Upgrade';
      const upgradeValue = stringHeader(request.headers.upgrade);
      if (!upgradeValue || !/^websocket$/iu.test(upgradeValue.trim())) throw new Error('Proxy request is invalid.');
      headers.upgrade = 'websocket';
      const lines = [`${request.method ?? 'GET'} ${target.path} HTTP/${request.httpVersion}`];
      for (const [name, value] of Object.entries(headers)) {
        if (value === undefined) continue;
        const values = Array.isArray(value) ? value : [value];
        for (const entry of values) lines.push(`${name}: ${entry}`);
      }
      upstream.write(`${lines.join('\r\n')}\r\n\r\n`);
      if (head.length) upstream.write(head);
      this.pipeTunnel(client, upstream, release);
    } catch {
      if (upstream) upstream.destroy();
      rejectSocket(client, 400, 'Proxy request is invalid.');
      release();
    }
  }

  private pipeTunnel(client: Socket, upstream: Socket, release: () => void): void {
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      client.destroy();
      upstream.destroy();
      release();
    };
    client.setTimeout(this.configuration.idleTimeoutMs, close);
    upstream.setTimeout(this.configuration.idleTimeoutMs, close);
    client.on('error', close);
    upstream.on('error', close);
    client.on('close', close);
    upstream.on('close', close);
    client.pipe(upstream);
    upstream.pipe(client);
  }

  private acquire(): (() => void) | null {
    if (this.activeConnections >= this.configuration.maxConnections) return null;
    this.activeConnections += 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.activeConnections = Math.max(0, this.activeConnections - 1);
    };
  }

  private isLocalHealthCheck(request: IncomingMessage): boolean {
    return request.method === 'GET' && request.url === '/healthz' &&
      request.headers.host === `127.0.0.1:${this.configuration.port}` &&
      isLoopbackAddress(request.socket.remoteAddress);
  }
}

type HttpTarget = Readonly<{ host: string; hostHeader: string; path: string }>;

function parseHttpTarget(rawTarget: string | undefined): HttpTarget | null {
  return parseAbsoluteTarget(rawTarget, 'http:');
}

function parseWebSocketTarget(rawTarget: string | undefined): HttpTarget | null {
  return parseAbsoluteTarget(rawTarget, 'ws:');
}

function parseAbsoluteTarget(rawTarget: string | undefined, protocol: 'http:' | 'ws:'): HttpTarget | null {
  if (!rawTarget || rawTarget.length > 8_192 || /[\u0000-\u0020\u007f\\]/u.test(rawTarget)) return null;
  let url: URL;
  try { url = new URL(rawTarget); } catch { return null; }
  if (url.protocol !== protocol || url.username || url.password || url.hash || (url.port && url.port !== '80')) return null;
  const hostname = unbracket(url.hostname);
  if (!hostname) return null;
  const authority = hostname.includes(':') ? `[${hostname}]` : hostname;
  return { host: hostname, hostHeader: authority, path: `${url.pathname || '/'}${url.search}` };
}

function parseConnectTarget(rawTarget: string | undefined): HttpTarget | null {
  if (!rawTarget || rawTarget.length > 320 || /[\s/@?#\\]/u.test(rawTarget)) return null;
  let rawHost: string;
  let explicitPort: string;
  if (rawTarget.startsWith('[')) {
    const match = /^\[([0-9a-f:.]+)\]:(\d{1,5})$/iu.exec(rawTarget);
    if (!match) return null;
    rawHost = match[1]!;
    explicitPort = match[2]!;
  } else {
    const match = /^([^:[\]]+):(\d{1,5})$/u.exec(rawTarget);
    if (!match) return null;
    rawHost = match[1]!;
    explicitPort = match[2]!;
  }
  if (explicitPort !== '443') return null;
  const host = unbracket(rawHost);
  if (!host) return null;
  const authority = host.includes(':') ? `[${host}]` : host;
  return { host, hostHeader: `${authority}:443`, path: '' };
}

function filteredHeaders(headers: IncomingHttpHeaders): Record<string, string | string[] | undefined> {
  const blocked = new Set(PROXY_HEADERS);
  const connection = stringHeader(headers.connection);
  for (const name of connection?.split(',') ?? []) {
    const normalized = name.trim().toLowerCase();
    if (normalized) blocked.add(normalized);
  }
  blocked.add('host');
  const output: Record<string, string | string[] | undefined> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (!blocked.has(name.toLowerCase())) output[name] = value;
  }
  return output;
}

function hasHeader(headers: IncomingHttpHeaders, name: string): boolean {
  return headers[name.toLowerCase()] !== undefined;
}

function isWebSocketUpgrade(headers: IncomingHttpHeaders): boolean {
  const connection = stringHeader(headers.connection)?.toLowerCase().split(',').map((part) => part.trim()) ?? [];
  return connection.includes('upgrade') && stringHeader(headers.upgrade)?.trim().toLowerCase() === 'websocket';
}

function stringHeader(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value.length === 1 ? value[0] : undefined;
  return value;
}

function connectPinned(address: string, family: 4 | 6, port: number, timeoutMs: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({ host: address, family, port });
    const timer = setTimeout(() => socket.destroy(new Error('Upstream connect timed out.')), timeoutMs);
    timer.unref();
    const failed = (error: Error) => {
      clearTimeout(timer);
      reject(error);
    };
    socket.once('error', failed);
    socket.once('connect', () => {
      clearTimeout(timer);
      socket.off('error', failed);
      resolve(socket);
    });
  });
}

function respond(response: ServerResponse, status: number, message: string): void {
  if (response.destroyed || response.headersSent) {
    response.destroy();
    return;
  }
  response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', connection: 'close' });
  response.end(`${message}\n`);
}

function rejectSocket(socket: Socket, status: number, message: string): void {
  if (!socket.destroyed) {
    socket.end(`HTTP/1.1 ${status} ${status === 503 ? 'Service Unavailable' : 'Bad Request'}\r\nConnection: close\r\nContent-Length: ${Buffer.byteLength(message) + 1}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n${message}\n`);
  }
}

function unbracket(host: string): string {
  return host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
}
