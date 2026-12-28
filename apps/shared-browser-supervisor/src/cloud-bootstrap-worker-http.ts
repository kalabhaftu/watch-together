import { X509Certificate } from 'node:crypto';
import { request } from 'node:https';
import { checkServerIdentity } from 'node:tls';
import { sameRemoteFingerprint } from './remote-worker-protocol.js';

/** Connect directly to the pinned enrollment listener. Never follow redirects. */
export async function requestWorkerEnrollment(
  origin: string, fingerprint: string, ca: Buffer, body: object,
): Promise<unknown | null> {
  const payload = Buffer.from(JSON.stringify(body));
  return new Promise((resolve, reject) => {
    const fail = () => reject(new Error('Cloud worker enrollment request failed.'));
    const req = request(new URL('/v1/cloud-worker/enroll', origin), {
      method: 'POST', ca, minVersion: 'TLSv1.3', timeout: 10_000,
      headers: { 'content-type': 'application/json', 'content-length': payload.length },
      checkServerIdentity(host, cert) {
        const error = checkServerIdentity(host, cert);
        if (error) return error;
        if (!cert.raw || !sameRemoteFingerprint(new X509Certificate(cert.raw).fingerprint256, fingerprint)) {
          return new Error('Cloud enrollment listener pin did not match.');
        }
        return undefined;
      },
    }, (res) => {
      if (res.statusCode === 425) { res.resume(); resolve(null); return; }
      if (res.statusCode !== 200) { res.resume(); fail(); return; }
      const chunks: Buffer[] = [];
      let length = 0;
      res.on('data', (chunk: Buffer) => {
        length += chunk.length;
        if (length > 65_536) { res.destroy(); fail(); return; }
        chunks.push(chunk);
      });
      res.on('error', fail);
      res.on('end', () => {
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown); }
        catch { fail(); }
      });
    });
    req.on('timeout', () => req.destroy(Object.assign(new Error('Enrollment timed out.'), { code: 'ETIMEDOUT' })));
    req.on('error', (error: NodeJS.ErrnoException) => {
      if (['ECONNREFUSED', 'ENETUNREACH', 'EHOSTUNREACH', 'EAI_AGAIN', 'ETIMEDOUT'].includes(error.code ?? '')) resolve(null);
      else fail(); // TLS and authentication failures are never retried.
    });
    req.end(payload);
  });
}
