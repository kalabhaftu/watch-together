import { createPrivateKey, generateKeyPairSync, randomBytes, X509Certificate } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { isSharedBrowserUuid } from '../../../packages/contracts/shared-browser.js';
import { assertBootstrapDirectory, readBootstrapPrivateFile } from './cloud-bootstrap-files.js';
import { privateBootstrapIp } from './cloud-bootstrap-network.js';
import { requestWorkerEnrollment } from './cloud-bootstrap-worker-http.js';
import { startCloudWorkerSidecar } from './cloud-bootstrap-sidecar.js';
import { readRemoteWorkerScope, remoteFingerprint } from './remote-worker-protocol.js';

const ROOT = '/etc/watch-shared-browser/remote';
const ENROLLMENT_CA = '/etc/watch-shared-browser/enrollment-ca.pem';
const execute = promisify(execFile);
const invalid = () => new Error('Invalid cloud worker bootstrap.');

async function inputData(): Promise<{ origin: string; listenerFingerprint: string; sessionId: string; token: string }> {
  let input = '';
  for await (const chunk of process.stdin) {
    input += String(chunk);
    if (input.length > 4096) throw invalid();
  }
  const raw: unknown = JSON.parse(Buffer.from(input.trim(), 'base64').toString('utf8'));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid();
  const data = raw as Record<string, unknown>;
  if (Object.keys(data).length !== 4 || typeof data.origin !== 'string' ||
      !remoteFingerprint(data.listenerFingerprint) || !isSharedBrowserUuid(data.sessionId) ||
      typeof data.token !== 'string' || !/^[A-Za-z0-9_-]{43}$/u.test(data.token)) throw invalid();
  const origin = new URL(data.origin);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw invalid();
  return { origin: origin.origin, listenerFingerprint: data.listenerFingerprint as string,
    sessionId: data.sessionId.toLowerCase(), token: data.token };
}

function pem(value: unknown): string {
  if (typeof value !== 'string' || value.length > 65_536 || !value.includes('-----BEGIN CERTIFICATE-----')) throw invalid();
  return value;
}

/** Run once on the prebuilt worker image, as the dedicated watch-sb user. */
async function bootstrap(): Promise<void> {
  if (process.platform !== 'linux') throw invalid();
  await assertBootstrapDirectory(ROOT);
  const input = await inputData();
  const listenerCa = await readBootstrapPrivateFile(ENROLLMENT_CA, 65_536);
  const temporary = await mkdtemp(join(ROOT, '.enroll-'));
  const created: string[] = [];
  try {
    const key = generateKeyPairSync('ec', { namedCurve: 'prime256v1', privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } }).privateKey;
    const temporaryKey = join(temporary, 'key.pem');
    await writeFile(temporaryKey, key, { mode: 0o600, flag: 'wx' });
    const { stdout: csr } = await execute('openssl', ['req', '-new', '-key', temporaryKey, '-subj', '/CN=watch-shared-browser-worker'], { timeout: 10_000, maxBuffer: 8192 });
    let response: unknown | null = null;
    const deadline = Date.now() + 300_000;
    while (Date.now() < deadline && response === null) {
      response = await requestWorkerEnrollment(input.origin, input.listenerFingerprint, listenerCa, { sessionId: input.sessionId, token: input.token, csr });
      if (response === null) await delay(1000);
    }
    if (!response || typeof response !== 'object' || Array.isArray(response)) throw invalid();
    const row = response as Record<string, unknown>;
    const scope = readRemoteWorkerScope(row.scope);
    const supervisorFingerprint = remoteFingerprint(row.supervisorFingerprint);
    const gatewayFingerprint = remoteFingerprint(row.gatewayFingerprint);
    if (!scope || scope.sessionId !== input.sessionId || !privateBootstrapIp(row.privateIp) ||
        !Number.isInteger(row.workerPort) || Number(row.workerPort) < 1 || Number(row.workerPort) > 65535 ||
        !supervisorFingerprint || !gatewayFingerprint || supervisorFingerprint === gatewayFingerprint) throw invalid();
    const cert = pem(row.certificate), ca = pem(row.serverCa), clientCa = pem(row.clientCa);
    const workerCert = new X509Certificate(cert), serverCa = new X509Certificate(ca);
    if (!serverCa.ca || !workerCert.verify(serverCa.publicKey) || !workerCert.checkIP(row.privateIp) ||
        !workerCert.checkPrivateKey(createPrivateKey(key)) || Date.parse(workerCert.validTo) <= Date.now()) throw invalid();
    const files: Array<[string, string]> = [
      ['worker.key', key], ['worker.pem', cert], ['client-ca.pem', clientCa],
      ['neko-proxy.token', randomBytes(32).toString('base64url')],
      ['worker.json', JSON.stringify({
        scope, bindHost: row.privateIp, port: row.workerPort, caFile: join(ROOT, 'client-ca.pem'),
        certificateFile: join(ROOT, 'worker.pem'), privateKeyFile: join(ROOT, 'worker.key'),
        supervisorFingerprint, gatewayFingerprint, nekoOrigin: 'http://127.0.0.1:3181',
        nekoProxyTokenFile: join(ROOT, 'neko-proxy.token'), stateFile: join(ROOT, 'revocation.json'),
      })],
    ];
    for (const [name, contents] of files) {
      const path = join(ROOT, name);
      await writeFile(path, contents, { mode: 0o600, flag: 'wx' });
      created.push(path);
    }
    await startCloudWorkerSidecar(input.sessionId);
  } catch (error) {
    await Promise.all(created.map((path) => rm(path, { force: true })));
    throw error;
  } finally { await rm(temporary, { recursive: true, force: true }); }
}

void bootstrap().catch(() => { process.stderr.write('Cloud worker bootstrap failed.\n'); process.exitCode = 1; });
