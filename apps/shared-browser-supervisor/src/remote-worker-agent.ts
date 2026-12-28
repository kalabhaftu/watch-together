import { timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer, type Server } from 'node:https';
import type { TLSSocket } from 'node:tls';
import type { Duplex } from 'node:stream';
import { isNekoOperation } from '../../../packages/shared-browser-transport/neko-operations.js';
import { proxyNekoHttp, proxyNekoUpgrade } from '../../../packages/shared-browser-transport/neko-http-proxy.js';
import { loadRemoteWorkerAgentConfiguration, type RemoteWorkerAgentConfiguration } from './remote-worker-agent-config.js';
import { RemoteWorkerRevocationState } from './remote-worker-agent-state.js';
import { loadNekoDockerWorkerConfiguration, NekoDockerWorkerRuntime } from './docker-worker-runtime.js';
import type { SupervisorWorkerReference, SupervisorWorkerStart } from './model.js';
import {
  readRemoteWorkerSession, readRemoteWorkerStart, REMOTE_WORKER_MAX_BODY, sameRemoteFingerprint,
} from './remote-worker-protocol.js';

function reply(response: ServerResponse, status: number, value: object = {}): void {
  if (response.destroyed || response.writableEnded) return;
  const body = Buffer.from(JSON.stringify(value));
  response.writeHead(status, { 'content-type': 'application/json', 'content-length': body.length,
    'cache-control': 'no-store', connection: 'close', 'x-content-type-options': 'nosniff' });
  response.end(body);
}

async function bodyOf(request: IncomingMessage): Promise<unknown> {
  const length = request.headers['content-length'];
  if (!length || !/^\d+$/u.test(length) || Number(length) < 1 || Number(length) > REMOTE_WORKER_MAX_BODY ||
      request.headers['transfer-encoding'] !== undefined || request.headers.expect !== undefined ||
      request.headers['content-type'] !== 'application/json') throw new Error('Invalid request.');
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of request) {
    const data = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += data.length;
    if (size > Number(length)) throw new Error('Invalid request.');
    chunks.push(data);
  }
  if (size !== Number(length)) throw new Error('Invalid request.');
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks))) as unknown;
}

function sameToken(a: string, b: string): boolean {
  const left = Buffer.from(a), right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

// This executable is deliberately separate from the supervisor. Its sole
// authority is the immutable, operator-bootstrapped session on this VM.
export function createRemoteWorkerAgent(configuration: RemoteWorkerAgentConfiguration,
  runtime: NekoDockerWorkerRuntime, state: RemoteWorkerRevocationState): {
    server: Server; initialize(): Promise<void>; shutdown(): Promise<void>;
  } {
  let revoked = false;
  let reference: SupervisorWorkerReference | undefined;
  let session: SupervisorWorkerStart | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  let busy = false;
  let cleanup: Promise<void> | undefined;
  let cleaned = false;
  let timer: NodeJS.Timeout | undefined;
  const tunnels = new Set<Duplex>();
  const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
    const next = queue.then(operation);
    queue = next.catch(() => undefined);
    return next;
  };
  const revoke = (): Promise<void> => {
    revoked = true;
    for (const socket of tunnels) socket.destroy();
    tunnels.clear();
    if (cleaned) return Promise.resolve();
    if (cleanup) return cleanup;
    cleanup = enqueue(async () => {
      // Even when persistence fails, attempt to remove the worker. Retry both
      // until the durable marker and all Docker resources are confirmed.
      let failed = false;
      try { await state.revoke(); } catch { failed = true; }
      try { await runtime.stop(configuration.scope.sessionId, reference); } catch { failed = true; }
      if (failed) throw new Error('Remote worker cleanup failed.');
      reference = undefined;
      session = undefined;
      cleaned = true;
    }).finally(() => {
      cleanup = undefined;
      if (!cleaned) {
        clearTimeout(timer);
        timer = setTimeout(() => { void revoke().catch(() => undefined); }, 30_000);
        timer.unref();
      }
    });
    return cleanup;
  };
  const expired = () => Date.now() >= Date.parse(configuration.scope.expiresAt);
  const server = createServer({ ca: configuration.ca, cert: configuration.certificate, key: configuration.privateKey,
    requestCert: true, rejectUnauthorized: true, minVersion: 'TLSv1.3' }, (request, response) => {
    void (async () => {
      const socket = request.socket as TLSSocket;
      const peerPin = socket.getPeerCertificate().fingerprint256;
      if (socket.authorized && configuration.gatewayFingerprint && configuration.nekoOrigin && configuration.nekoProxyToken &&
          sameRemoteFingerprint(peerPin, configuration.gatewayFingerprint)) {
        if (revoked || expired() || !reference || !session || !isNekoOperation(request.method, request.url)) { reply(response, 403); request.resume(); return; }
        tunnels.add(socket);
        socket.once('close', () => tunnels.delete(socket));
        await proxyNekoHttp(request, response, configuration.nekoOrigin, configuration.nekoProxyToken);
        return;
      }
      if (!socket.authorized || !sameRemoteFingerprint(peerPin, configuration.supervisorFingerprint)) {
        reply(response, 403); request.resume(); return;
      }
      if (request.method !== 'POST' || !['/v1/worker/start', '/v1/worker/status', '/v1/worker/stop'].includes(request.url ?? '')) {
        reply(response, 404); request.resume(); return;
      }
      let body: unknown;
      try { body = await bodyOf(request); } catch { reply(response, 400); return; }
      if (request.url === '/v1/worker/stop') {
        if (!readRemoteWorkerSession(body, configuration.scope)) { reply(response, 400); return; }
        try { await revoke(); reply(response, 200, { stopped: true }); } catch { reply(response, 503); }
        return;
      }
      const input = request.url === '/v1/worker/start' ? readRemoteWorkerStart(body, configuration.scope) : null;
      if (request.url === '/v1/worker/start' ? !input : !readRemoteWorkerSession(body, configuration.scope)) {
        reply(response, 400); return;
      }
      if (revoked || expired()) {
        if (expired()) void revoke().catch(() => undefined);
        reply(response, 409); return;
      }
      if (busy) { reply(response, 503); return; }
      busy = true;
      try {
        const result = await enqueue(async () => {
          if (revoked || expired()) throw new Error('Session ended.');
          if (input) {
            if (session && !sameToken(session.nekoAdminToken, input.nekoAdminToken)) throw new Error('Session changed.');
            reference = await runtime.ensureStarted(input);
            session = input;
            return { containerId: reference.containerId };
          }
          const running = !!reference && !!session && await runtime.isRunning(reference, session).catch(() => false);
          return { running, containerId: running ? reference!.containerId : null };
        });
        if (revoked || expired()) {
          void revoke().catch(() => undefined);
          reply(response, 409);
        } else reply(response, 200, result);
      } catch {
        if (input || expired()) void revoke().catch(() => undefined);
        reply(response, 503);
      } finally { busy = false; }
    })().catch(() => reply(response, 503));
  });
  server.maxConnections = 8;
  server.headersTimeout = 5_000;
  server.requestTimeout = 45_000;
  server.keepAliveTimeout = 1_000;
  server.on('checkContinue', (_request, response) => reply(response, 417));
  server.on('upgrade', (request, socket, head) => {
    const tls = request.socket as TLSSocket;
    if (!tls.authorized || !configuration.gatewayFingerprint || !configuration.nekoOrigin || !configuration.nekoProxyToken ||
        !sameRemoteFingerprint(tls.getPeerCertificate().fingerprint256, configuration.gatewayFingerprint) ||
        revoked || expired() || !reference || !session || !isNekoOperation(request.method, request.url, true)) { socket.destroy(); return; }
    tunnels.add(socket);
    socket.once('close', () => tunnels.delete(socket));
    proxyNekoUpgrade(request, socket, head, configuration.nekoOrigin, tunnels, configuration.nekoProxyToken);
  });
  return {
    server,
    async initialize() {
      revoked = await state.revoked();
      if (revoked || expired()) { void revoke().catch(() => undefined); return; }
      timer = setTimeout(() => { void revoke().catch(() => undefined); }, Date.parse(configuration.scope.expiresAt) - Date.now());
      timer.unref();
    },
    async shutdown() {
      clearTimeout(timer);
      await revoke();
      clearTimeout(timer);
    },
  };
}

async function main(): Promise<void> {
  const configuration = await loadRemoteWorkerAgentConfiguration();
  const state = await RemoteWorkerRevocationState.open(configuration.stateFile, configuration.scope.sessionId);
  try {
    const runtime = new NekoDockerWorkerRuntime(loadNekoDockerWorkerConfiguration());
    const agent = createRemoteWorkerAgent(configuration, runtime, state);
    await agent.initialize();
    await new Promise<void>((resolve, reject) => {
      agent.server.once('error', reject);
      agent.server.listen(configuration.port, configuration.bindHost, () => {
        agent.server.removeListener('error', reject); resolve();
      });
    });
    let stopping = false;
    const shutdown = () => {
      if (stopping) return;
      stopping = true;
      agent.server.close();
      void agent.shutdown().catch(() => { process.exitCode = 1; }).finally(() => state.close());
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    await state.close();
    throw error;
  }
}

if (process.argv[1] && /(?:^|\/)remote-worker-agent\.js$/u.test(process.argv[1])) {
  void main().catch(() => {
    process.stderr.write('Remote worker agent could not start. Check private bootstrap and Docker configuration.\n');
    process.exitCode = 1;
  });
}
