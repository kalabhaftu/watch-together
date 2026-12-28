import { execFile } from 'node:child_process';
import { createPublicKey, randomBytes, X509Certificate } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { CloudBootstrapConfiguration } from './cloud-bootstrap-config.js';
import { privateBootstrapIp } from './cloud-bootstrap-network.js';

const run = promisify(execFile);

/** Sign only a verified P-256 request with a server-controlled private IP SAN. */
export async function signCloudWorkerCertificate(config: CloudBootstrapConfiguration, csr: string, ip: string): Promise<X509Certificate> {
  if (!privateBootstrapIp(ip) || csr.length > 8192 || !/^-----BEGIN (?:NEW )?CERTIFICATE REQUEST-----\r?\n[\s\S]+-----END (?:NEW )?CERTIFICATE REQUEST-----\s*$/u.test(csr)) {
    throw new Error('Invalid worker certificate request.');
  }
  const dir = await mkdtemp(join(tmpdir(), 'watch-worker-ca-'));
  const csrPath = join(dir, 'request.pem'), caPath = join(dir, 'ca.pem'), keyPath = join(dir, 'ca.key');
  const extPath = join(dir, 'extensions.cnf'), certPath = join(dir, 'worker.pem');
  const options = { timeout: 10_000, maxBuffer: 32_768, windowsHide: true };
  try {
    await Promise.all([
      writeFile(csrPath, csr, { mode: 0o600 }), writeFile(caPath, config.serverCa, { mode: 0o600 }),
      writeFile(keyPath, config.serverCaKey, { mode: 0o600 }),
      writeFile(extPath, `subjectAltName=IP:${ip}\nextendedKeyUsage=serverAuth\nbasicConstraints=critical,CA:FALSE\nkeyUsage=critical,digitalSignature\n`, { mode: 0o600 }),
    ]);
    await run('openssl', ['req', '-in', csrPath, '-verify', '-noout'], options);
    const { stdout: publicPem } = await run('openssl', ['req', '-in', csrPath, '-pubkey', '-noout'], options);
    const key = createPublicKey(publicPem);
    if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') throw new Error('Invalid worker public key.');
    await run('openssl', ['x509', '-req', '-in', csrPath, '-CA', caPath, '-CAkey', keyPath,
      '-set_serial', '0x' + randomBytes(16).toString('hex'), '-days', '1', '-sha256', '-extfile', extPath,
      '-subj', '/CN=watch-shared-browser-worker', '-out', certPath], options);
    const { readFile } = await import('node:fs/promises');
    const cert = new X509Certificate(await readFile(certPath));
    const ca = new X509Certificate(config.serverCa);
    if (!cert.verify(ca.publicKey) || cert.checkIP(ip) !== ip ||
        !cert.publicKey.export({ type: 'spki', format: 'der' }).equals(key.export({ type: 'spki', format: 'der' }))) {
      throw new Error('Worker certificate verification failed.');
    }
    return cert;
  } finally { await rm(dir, { recursive: true, force: true }); }
}
