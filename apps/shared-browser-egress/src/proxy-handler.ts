import { Agent, request as httpRequest, type IncomingHttpHeaders, type IncomingMessage, type ServerResponse } from 'node:http';
import { createConnection, type LookupFunction, type Socket } from 'node:net';
import { DestinationResolutionError, resolvePinnedDestination, type PinnedDestination } from './destination-resolver.js';
import type { EgressConfiguration } from './config.js';
import { isLoopbackAddress } from './ip-policy.js';
import type { EgressFailure } from './egress-failure-counters.js';

const PROXY_HEADERS = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade']);
const SAFE_METHOD = /^[!#$%&'*+.^_`|~0-9A-Za-z-]{1,32}$/u;

export class ProxyHandler {
  private readonly configuration: EgressConfiguration;
  private readonly recordFailure: (failure: EgressFailure) => void;
  private activeConnections = 0;
  private readonly activeByWorker = new Map<string, number>();

  constructor(configuration: EgressConfiguration, recordFailure: (failure: EgressFailure) => void) {
    this.configuration = configuration;
    this.recordFailure = recordFailure;
  }

  handleRequest(request: IncomingMessage, response: ServerResponse): void {
    // A client may disconnect while DNS or the upstream connection is pending.
    // IncomingMessage can emit an error after the abort notification.
    request.on('error', () => response.destroy());
    response.on('error', () => request.destroy());
    if (this.isLocalHealthCheck(request)) {
      response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', connection: 'close' });
      response.end('ok\n');
      return;
    }
    const release = this.acquire(request.socket.remoteAddress);
    if (!release) {
      this.recordFailure('capacity');
      respond(response, 503, 'Proxy capacity is unavailable.');
      request.resume();
      return;
    }
    void this.forwardHttp(request, response, release);
  }

  handleConnect(request: IncomingMessage, client: Socket, head: Buffer): void {
    protectPendingSocket(client);
    client.pause();
    const release = this.acquire(client.remoteAddress);
    if (!release) {
      this.recordFailure('capacity');
      rejectSocket(client, 503, 'Proxy capacity is unavailable.');
      return;
    }
    void this.tunnel(request, client, head, release);
  }

  handleUpgrade(request: IncomingMessage, client: Socket, head: Buffer): void {
    protectPendingSocket(client);
    client.pause();
    const release = this.acquire(client.remoteAddress);
    if (!release) {
      this.recordFailure('capacity');
      rejectSocket(client, 503, 'Proxy capacity is unavailable.');
      return;
    }
    void this.upgrade(request, client, head, release);
  }

  private async forwardHttp(request: IncomingMessage, response: ServerResponse, release: () => void): Promise<void> {
    let stage: EgressFailure = 'request';
    try {
      if (hasHeader(request.headers, 'proxy-authorization') || hasHeader(request.headers, 'expect')) {
        request.resume();
        this.recordFailure('request');
        respond(response, 400, 'Proxy request is invalid.');
        release();
        return;
      }
      const method = request.method ?? '';
      if (!SAFE_METHOD.test(method) || method.toUpperCase() === 'CONNECT' || method.toUpperCase() === 'TRACE') {
        request.resume();
        this.recordFailure('request');
        respond(response, 405, 'Proxy request is invalid.');
        release();
        return;
      }
      const target = parseHttpTarget(request.url);
      if (!target) {
        request.resume();
        this.recordFailure('request');
        respond(response, 400, 'Proxy request is invalid.');
        release();
        return;
      }
      stage = 'destination';
      const destination = await resolvePinnedDestination(
        target.host,
        80,
        this.configuration.resolveTimeoutMs,
      );
      if (response.destroyed) {
        release();
        return;
      }
      stage = 'upstream';
      const headers = filteredHeaders(request.headers);
      headers.host = target.hostHeader;
      headers.connection = 'close';
      const agent = new Agent({
        keepAlive: false,
        maxSockets: 1,
        maxTotalSockets: 1,
        autoSelectFamily: true,
        autoSelectFamilyAttemptTimeout: 250,
        lookup: createPinnedLookup(destination),
      });
      const upstream = httpRequest({
        hostname: destination.host,
        port: destination.port,
        method: request.method,
        path: target.path,
        headers,
        agent,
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
        upstreamResponse.once('error', () => response.destroy());
        const responseHeaders = filteredHeaders(upstreamResponse.headers);
        responseHeaders.connection = 'close';
        response.writeHead(upstreamResponse.statusCode ?? 502, responseHeaders);
        upstreamResponse.pipe(response);
      });
      upstream.once('error', () => {
        this.recordFailure('upstream');
        clearTimeout(connectTimer);
        agent.destroy();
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
        agent.destroy();
        if (!gotResponse && !response.writableEnded && !response.destroyed) {
          respond(response, 502, 'Destination is unavailable.');
        }
        release();
      });
      request.once('aborted', () => upstream.destroy());
      request.pipe(upstream);
    } catch (error) {
      this.recordFailure(stage === 'destination' && error instanceof DestinationResolutionError ? error.reason : stage);
      if (!response.destroyed && !response.headersSent) respond(response, 403, 'Destination is unavailable.');
      else response.destroy();
      release();
    }
  }

  private async tunnel(request: IncomingMessage, client: Socket, head: Buffer, release: () => void): Promise<void> {
    let upstream: Socket | null = null;
    let stage: EgressFailure = 'request';
    try {
      if (hasHeader(request.headers, 'proxy-authorization')) throw new Error('Proxy request is invalid.');
      const target = parseConnectTarget(request.url);
      if (!target) throw new Error('Proxy request is invalid.');
      stage = 'destination';
      const destination = await resolvePinnedDestination(target.host, 443, this.configuration.resolveTimeoutMs);
      if (client.destroyed) {
        release();
        return;
      }
      stage = 'upstream';
      upstream = await connectPinned(destination, this.configuration.connectTimeoutMs);
      if (client.destroyed) {
        upstream.destroy();
        release();
        return;
      }
      client.write('HTTP/1.1 200 Connection Established\r\nProxy-Agent: Watch-Egress\r\n\r\n');
      if (head.length) upstream.write(head);
      this.pipeTunnel(client, upstream, release);
    } catch (error) {
      this.recordFailure(stage === 'destination' && error instanceof DestinationResolutionError ? error.reason : stage);
      if (upstream) upstream.destroy();
      rejectSocket(client, 403, 'Destination is unavailable.');
      release();
    }
  }

  private async upgrade(request: IncomingMessage, client: Socket, head: Buffer, release: () => void): Promise<void> {
    let upstream: Socket | null = null;
    let stage: EgressFailure = 'request';
    try {
      if (
        hasHeader(request.headers, 'proxy-authorization') ||
        request.method !== 'GET' ||
        !isWebSocketUpgrade(request.headers)
      ) throw new Error('Proxy request is invalid.');
      const target = parseWebSocketTarget(request.url);
      if (!target) throw new Error('Proxy request is invalid.');
      stage = 'destination';
      const destination = await resolvePinnedDestination(target.host, 80, this.configuration.resolveTimeoutMs);
      if (client.destroyed) {
        release();
        return;
      }
      stage = 'upstream';
      upstream = await connectPinned(destination, this.configuration.connectTimeoutMs);
      if (client.destroyed) {
        upstream.destroy();
        release();
        return;
      }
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
    } catch (error) {
      this.recordFailure(stage === 'destination' && error instanceof DestinationResolutionError ? error.reason : stage);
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
    if (client.destroyed || upstream.destroyed) {
      close();
      return;
    }
    client.setTimeout(this.configuration.idleTimeoutMs, close);
    upstream.setTimeout(this.configuration.idleTimeoutMs, close);
    client.on('error', close);
    upstream.on('error', close);
    client.on('close', close);
    upstream.on('close', close);
    client.pipe(upstream);
    upstream.pipe(client);
  }

  private acquire(remoteAddress: string | undefined): (() => void) | null {
    const workerAddress = workerAddressKey(remoteAddress);
    const workerConnections = this.activeByWorker.get(workerAddress) ?? 0;
    if (
      this.activeConnections >= this.configuration.maxConnections ||
      workerConnections >= this.configuration.maxConnectionsPerWorker
    ) return null;
    this.activeConnections += 1;
    this.activeByWorker.set(workerAddress, workerConnections + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      this.activeConnections = Math.max(0, this.activeConnections - 1);
      const remaining = (this.activeByWorker.get(workerAddress) ?? 1) - 1;
      if (remaining > 0) this.activeByWorker.set(workerAddress, remaining);
      else this.activeByWorker.delete(workerAddress);
    };
  }

  private isLocalHealthCheck(request: IncomingMessage): boolean {
    return request.method === 'GET' && request.url === '/healthz' &&
      request.headers.host === `127.0.0.1:${this.configuration.port}` &&
      isLoopbackAddress(request.socket.remoteAddress);
  }
}

// The tunnel owns its capacity slot until its pending work finishes. Keep an
// error handler installed before any await, including on rejected connections.
function protectPendingSocket(socket: Socket): void {
  socket.on('error', () => socket.destroy());
}

function workerAddressKey(rawAddress: string | undefined): string {
  const normalized = rawAddress?.toLowerCase() || 'unknown';
  return normalized.startsWith('::ffff:') ? normalized.slice(7) : normalized;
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

function createPinnedLookup(destination: PinnedDestination): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all) {
      callback(null, destination.addresses.map(({ address, family }) => ({ address, family })));
      return;
    }
    const first = destination.addresses[0];
    if (!first) {
      callback(Object.assign(new Error('Destination is unavailable.'), { code: 'ENOTFOUND' }), '', 0);
      return;
    }
    callback(null, first.address, first.family);
  };
}

function connectPinned(destination: PinnedDestination, timeoutMs: number): Promise<Socket> {
  return new Promise((resolve, reject) => {
    const socket = createConnection({
      host: destination.host,
      port: destination.port,
      family: 0,
      autoSelectFamily: true,
      autoSelectFamilyAttemptTimeout: 250,
      lookup: createPinnedLookup(destination),
    });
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
