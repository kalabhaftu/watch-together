import { timingSafeEqual } from 'node:crypto';
import { request as httpsRequest } from 'node:https';
import { checkServerIdentity, type ConnectionOptions } from 'node:tls';
import { readSharedBrowserRemoteEndpoint, type SharedBrowserRemoteEndpoint } from '../../../packages/contracts/shared-browser-remote.js';

export type RemoteNekoCredentials = { ca: Buffer; cert: Buffer; key: Buffer };

/** Authenticate the provisioned worker by both its CA/hostname and its enrolled certificate. */
export function remoteNekoTls(endpoint: SharedBrowserRemoteEndpoint, credentials: RemoteNekoCredentials): ConnectionOptions {
  const remote = readSharedBrowserRemoteEndpoint(endpoint);
  if (!remote) throw new Error('Invalid remote browser endpoint.');
  const expected = Buffer.from(remote.serverFingerprint, 'hex');
  return {
    ...credentials, minVersion: 'TLSv1.3', rejectUnauthorized: true,
    checkServerIdentity(host, cert) {
      const error = checkServerIdentity(host, cert);
      if (error) return error;
      const actual = Buffer.from((cert.fingerprint256 ?? '').replaceAll(':', ''), 'hex');
      return actual.length === expected.length && timingSafeEqual(actual, expected)
        ? undefined : new Error('Remote browser certificate does not match enrollment.');
    },
  };
}

/** Fetch-like bounded transport for the gateway's fixed Neko operations. */
export function requestRemoteNeko(endpoint: URL, method: string, headers: Headers, body: string | undefined,
  signal: AbortSignal, tls: ConnectionOptions): Promise<Response> {
  if (endpoint.protocol !== 'https:') return Promise.reject(new Error('Invalid remote browser endpoint.'));
  const outgoing: Record<string, string> = {};
  headers.forEach((value, name) => { outgoing[name] = value; });
  if (body !== undefined) outgoing['content-length'] = String(Buffer.byteLength(body));
  return new Promise((resolve, reject) => {
    const request = httpsRequest(endpoint, { ...tls, method, headers: outgoing, signal, agent: false }, (response) => {
      const chunks: Buffer[] = [];
      let size = 0;
      response.on('data', (chunk: Buffer) => {
        size += chunk.length;
        if (size > 32 * 1024) { response.destroy(); reject(new Error('Remote browser response is too large.')); return; }
        chunks.push(chunk);
      });
      response.on('error', reject);
      response.on('end', () => {
        try {
          const status = response.statusCode ?? 502;
          const resultHeaders = new Headers();
          for (const [name, values] of Object.entries(response.headersDistinct)) {
            for (const value of values ?? []) resultHeaders.append(name, value);
          }
          const bytes = new Uint8Array(Buffer.concat(chunks, size));
          resolve(new Response([204, 205, 304].includes(status) ? null : bytes, { status, headers: resultHeaders }));
        } catch (error) { reject(error); }
      });
    });
    request.on('error', reject);
    request.end(body);
  });
}
