import { createPrivateKey, X509Certificate } from 'node:crypto';
import { isIP } from 'node:net';
import { isAbsolute } from 'node:path';
import { assertBootstrapDirectory, readBootstrapPrivateFile } from './cloud-bootstrap-files.js';
import { remoteFingerprint } from './remote-worker-protocol.js';
import { privateBootstrapIp } from './cloud-bootstrap-network.js';

export type CloudBootstrapConfiguration = {
  origin: string; bindHost: string; port: number; workerPort: number; stateDirectory: string;
  listenerCertificate: Buffer; listenerPrivateKey: Buffer; listenerFingerprint: string;
  serverCa: Buffer; serverCaKey: Buffer; clientCa: Buffer;
  supervisorCertificate: Buffer; supervisorPrivateKey: Buffer;
  supervisorFingerprint: string; gatewayFingerprint: string;
};

function invalid(): Error { return new Error('Invalid cloud bootstrap configuration.'); }

function certificate(data: Buffer): X509Certificate {
  const cert = new X509Certificate(data);
  if (Date.parse(cert.validFrom) > Date.now() || Date.parse(cert.validTo) <= Date.now()) throw invalid();
  return cert;
}

/** Load operator-owned files only when cloud bootstrap is explicitly configured. */
export async function loadCloudBootstrapConfiguration(): Promise<CloudBootstrapConfiguration> {
  if (process.platform !== 'linux') throw invalid();
  const raw: unknown = JSON.parse((await readBootstrapPrivateFile(process.env.SHARED_BROWSER_CLOUD_BOOTSTRAP_CONFIG_FILE, 16_384)).toString('utf8'));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid();
  const row = raw as Record<string, unknown>;
  const fields = ['origin', 'bindHost', 'port', 'workerPort', 'stateDirectory', 'listenerCertificateFile', 'listenerPrivateKeyFile',
    'serverCaFile', 'serverCaKeyFile', 'clientCaFile', 'supervisorCertificateFile', 'supervisorPrivateKeyFile', 'gatewayCertificateFile'];
  if (Object.keys(row).length !== fields.length || fields.some((key) => !(key in row)) || typeof row.origin !== 'string' ||
      !privateBootstrapIp(row.bindHost) ||
      typeof row.stateDirectory !== 'string' || !isAbsolute(row.stateDirectory) ||
      !Number.isInteger(row.port) || Number(row.port) < 1 || Number(row.port) > 65535 ||
      !Number.isInteger(row.workerPort) || Number(row.workerPort) < 1 || Number(row.workerPort) > 65535) throw invalid();
  const origin = new URL(row.origin);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw invalid();
  await assertBootstrapDirectory(row.stateDirectory);
  const [listenerCertificate, listenerPrivateKey, serverCa, serverCaKey, clientCa, supervisorCertificate, supervisorPrivateKey, gatewayCertificate] =
    await Promise.all(['listenerCertificateFile', 'listenerPrivateKeyFile', 'serverCaFile', 'serverCaKeyFile', 'clientCaFile',
      'supervisorCertificateFile', 'supervisorPrivateKeyFile', 'gatewayCertificateFile'].map((key) => readBootstrapPrivateFile(row[key], 65_536)));
  const listener = certificate(listenerCertificate!); const ca = certificate(serverCa!);
  const supervisor = certificate(supervisorCertificate!); const gateway = certificate(gatewayCertificate!);
  const clientAuthority = certificate(clientCa!);
  if (!listener.checkPrivateKey(createPrivateKey(listenerPrivateKey!)) || !ca.ca || !ca.checkPrivateKey(createPrivateKey(serverCaKey!)) ||
      !supervisor.checkPrivateKey(createPrivateKey(supervisorPrivateKey!)) || !clientAuthority.ca ||
      !supervisor.verify(clientAuthority.publicKey) || !gateway.verify(clientAuthority.publicKey) ||
      !(isIP(origin.hostname) ? listener.checkIP(origin.hostname) : listener.checkHost(origin.hostname)) ||
      supervisor.fingerprint256 === gateway.fingerprint256) throw invalid();
  return { origin: origin.origin, bindHost: row.bindHost, port: Number(row.port), workerPort: Number(row.workerPort), stateDirectory: row.stateDirectory,
    listenerCertificate: listenerCertificate!, listenerPrivateKey: listenerPrivateKey!, listenerFingerprint: remoteFingerprint(listener.fingerprint256)!,
    serverCa: serverCa!, serverCaKey: serverCaKey!, clientCa: clientCa!, supervisorCertificate: supervisorCertificate!, supervisorPrivateKey: supervisorPrivateKey!,
    supervisorFingerprint: remoteFingerprint(supervisor.fingerprint256)!, gatewayFingerprint: remoteFingerprint(gateway.fingerprint256)! };
}
