import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:https';
import { setTimeout as delay } from 'node:timers/promises';
import type { CloudBootstrapConfiguration } from './cloud-bootstrap-config.js';
import { signCloudWorkerCertificate } from './cloud-bootstrap-certificate.js';
import { CloudBootstrapState, type BootstrapRecord } from './cloud-bootstrap-state.js';
import { privateBootstrapIp } from './cloud-bootstrap-network.js';
import { readRemoteWorkerScope, remoteFingerprint, type RemoteWorkerScope } from './remote-worker-protocol.js';
import type { RemoteWorkerClientConfiguration } from './remote-worker-client.js';
import { readEnrollmentBody, reply } from './cloud-bootstrap-http.js';

const ENROLLMENT_MS = 5 * 60_000;
export type CloudBootstrapEndpoint = { origin: string; serverFingerprint: string };
function hash(token: string): string { return createHash('sha256').update(token).digest('hex'); }
function matches(row: BootstrapRecord, token: string): boolean {
  return timingSafeEqual(Buffer.from(row.tokenHash, 'hex'), Buffer.from(hash(token), 'hex'));
}

/** One-use HTTPS enrollment. Cloud user-data contains only an expiring token and public pin. */
export class CloudBootstrapEnrollment {
  private readonly server: Server;
  private requests = 0;
  private windowStart = Date.now();
  private constructor(private readonly config: CloudBootstrapConfiguration, private readonly state: CloudBootstrapState) {
    this.server = createServer({ cert: config.listenerCertificate, key: config.listenerPrivateKey, minVersion: 'TLSv1.3' }, (request, response) => {
      const now = Date.now();
      if (now - this.windowStart >= 60_000) { this.windowStart = now; this.requests = 0; }
      if (++this.requests > 120 || request.method !== 'POST' || request.url !== '/v1/cloud-worker/enroll') {
        reply(response, 429); request.resume(); return;
      }
      const peer = request.socket.remoteAddress?.replace(/^::ffff:/u, '');
      if (!peer || !privateBootstrapIp(peer)) { reply(response, 403); request.resume(); return; }
      void readEnrollmentBody(request).then((input) => this.enroll(input, peer)).then((result) => {
        reply(response, result ? 200 : 425, result ?? {});
      }).catch(() => reply(response, 403));
    });
    this.server.maxConnections = 32;
    this.server.headersTimeout = 5_000; this.server.requestTimeout = 15_000; this.server.keepAliveTimeout = 1_000;
    this.server.on('checkContinue', (_request, response) => reply(response, 417));
  }
  static async open(config: CloudBootstrapConfiguration): Promise<CloudBootstrapEnrollment> {
    const state = await CloudBootstrapState.open(config.stateDirectory);
    const enrollment = new CloudBootstrapEnrollment(config, state);
    try {
      await new Promise<void>((resolve, reject) => {
        enrollment.server.once('error', reject);
        enrollment.server.listen(config.port, config.bindHost, () => { enrollment.server.removeListener('error', reject); resolve(); });
      });
      return enrollment;
    } catch (error) { await state.close(); throw error; }
  }
  async prepare(input: RemoteWorkerScope): Promise<{ userData: string }> {
    const scope = readRemoteWorkerScope(input), now = Date.now();
    if (!scope || Date.parse(scope.expiresAt) <= now + 60_000 || Date.parse(scope.expiresAt) > now + 86_400_000) throw new Error('Invalid worker scope.');
    const token = randomBytes(32).toString('base64url');
    await this.state.update(async (rows) => {
      if (rows.some((row) => row.scope.sessionId === scope.sessionId)) throw new Error('Worker enrollment already exists.');
      return { rows: [...rows, { scope, tokenHash: hash(token), tokenExpiresAt: Math.min(now + ENROLLMENT_MS, Date.parse(scope.expiresAt)), privateIp: null, fingerprint: null }], result: undefined };
    });
    const data = Buffer.from(JSON.stringify({ origin: this.config.origin, listenerFingerprint: this.config.listenerFingerprint,
      sessionId: scope.sessionId, token })).toString('base64');
    return { userData: `#!/bin/sh\numask 077\n/usr/sbin/runuser -u watch-sb -- /opt/watch/bin/cloud-bootstrap-worker <<'WATCH_ENROLLMENT' && /bin/systemctl start watch-shared-browser-remote-worker.service\n${data}\nWATCH_ENROLLMENT\n` };
  }
  async bind(sessionId: string, privateIp: string): Promise<void> {
    if (!privateBootstrapIp(privateIp)) throw new Error('Invalid private worker address.');
    await this.state.update(async (rows) => {
      const row = rows.find((entry) => entry.scope.sessionId === sessionId);
      if (!row || (row.privateIp && row.privateIp !== privateIp) || (!row.fingerprint && row.tokenExpiresAt <= Date.now())) throw new Error('Worker enrollment cannot be bound.');
      row.privateIp = privateIp;
      return { rows, result: undefined };
    });
  }
  async wait(sessionId: string, signal?: AbortSignal): Promise<CloudBootstrapEndpoint> {
    const deadline = Date.now() + ENROLLMENT_MS;
    while (Date.now() < deadline) {
      signal?.throwIfAborted();
      const row = (await this.state.read()).find((entry) => entry.scope.sessionId === sessionId);
      if (!row || Date.parse(row.scope.expiresAt) <= Date.now()) throw new Error('Worker enrollment is unavailable.');
      if (row.privateIp && row.fingerprint) return { origin: `https://${row.privateIp}:${this.config.workerPort}`, serverFingerprint: row.fingerprint };
      if (row.tokenExpiresAt <= Date.now()) break;
      await delay(1000, undefined, { signal });
    }
    throw new Error('Worker enrollment timed out.');
  }
  client(scope: RemoteWorkerScope, endpoint: CloudBootstrapEndpoint): RemoteWorkerClientConfiguration {
    const parsed = readRemoteWorkerScope(scope); const origin = new URL(endpoint.origin); const pin = remoteFingerprint(endpoint.serverFingerprint);
    if (!parsed || !privateBootstrapIp(origin.hostname) || origin.protocol !== 'https:' || origin.username || origin.password ||
        origin.pathname !== '/' || origin.search || origin.hash || Number(origin.port || 443) !== this.config.workerPort || !pin) throw new Error('Invalid worker endpoint.');
    return { scope: parsed, origin: origin.origin, serverFingerprint: pin, ca: Buffer.from(this.config.serverCa),
      certificate: Buffer.from(this.config.supervisorCertificate), privateKey: Buffer.from(this.config.supervisorPrivateKey) };
  }
  async revoke(sessionId: string): Promise<void> {
    await this.state.update(async (rows) => ({ rows: rows.filter((row) => row.scope.sessionId !== sessionId), result: undefined }));
  }
  async close(): Promise<void> {
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
    await this.state.close();
  }
  private async enroll(input: Record<string, unknown>, peer: string): Promise<object | null> {
    if (Object.keys(input).length !== 3 || typeof input.sessionId !== 'string' || typeof input.token !== 'string' ||
        !/^[A-Za-z0-9_-]{43}$/u.test(input.token) || typeof input.csr !== 'string' || input.csr.length > 8192) throw new Error('Enrollment denied.');
    return this.state.update(async (rows) => {
      const row = rows.find((entry) => entry.scope.sessionId === input.sessionId);
      if (!row || !matches(row, input.token as string) || row.tokenExpiresAt <= Date.now() || row.fingerprint) throw new Error('Enrollment denied.');
      if (!row.privateIp) return { rows, result: null };
      if (row.privateIp !== peer) throw new Error('Enrollment denied.');
      const cert = await signCloudWorkerCertificate(this.config, input.csr as string, row.privateIp);
      row.fingerprint = remoteFingerprint(cert.fingerprint256);
      if (!row.fingerprint) throw new Error('Enrollment failed.');
      return { rows, result: { scope: row.scope, privateIp: row.privateIp, workerPort: this.config.workerPort,
        certificate: cert.toString(), serverCa: this.config.serverCa.toString('utf8'), clientCa: this.config.clientCa.toString('utf8'),
        supervisorFingerprint: this.config.supervisorFingerprint, gatewayFingerprint: this.config.gatewayFingerprint } };
    });
  }
}
