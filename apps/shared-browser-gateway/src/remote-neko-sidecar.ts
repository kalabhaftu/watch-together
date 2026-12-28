import { createServer } from 'node:http';
import type { Duplex } from 'node:stream';
import { isSharedBrowserUuid } from '../../../packages/contracts/shared-browser.js';
import { proxyNekoHttp, proxyNekoUpgrade } from '../../../packages/shared-browser-transport/neko-http-proxy.js';
import { matchesPrivateProxyToken, readPrivateProxyToken } from '../../../packages/shared-browser-transport/private-proxy-token.js';

/** Single-session sidecar. Publish its port to host loopback only. */
function startSidecar(): void {
  const sessionId = process.env.SHARED_BROWSER_REMOTE_SIDECAR_SESSION_ID;
  if (!isSharedBrowserUuid(sessionId)) throw new Error('Invalid session.');
  const token = readPrivateProxyToken(process.env.SHARED_BROWSER_REMOTE_SIDECAR_TOKEN_FILE);
  const origin = new URL(`http://neko-${sessionId.toLowerCase()}.shared-browser.internal:8080`);
  const tunnels = new Set<Duplex>();
  const server = createServer((request, response) => {
    if (request.method === 'GET' && request.url === '/health/live') {
      response.writeHead(204, { 'cache-control': 'no-store' }); response.end(); return;
    }
    if (!matchesPrivateProxyToken(request.headers['x-watch-worker-proxy'], token)) {
      response.writeHead(403, { 'cache-control': 'no-store' }); response.end(); return;
    }
    void proxyNekoHttp(request, response, origin);
  });
  server.on('upgrade', (request, socket, head) => {
    if (!matchesPrivateProxyToken(request.headers['x-watch-worker-proxy'], token)) { socket.destroy(); return; }
    proxyNekoUpgrade(request, socket, head, origin, tunnels);
  });
  server.maxConnections = 100;
  server.headersTimeout = 5_000;
  server.requestTimeout = 15_000;
  server.listen(3182, '0.0.0.0');
  const stop = () => { for (const socket of tunnels) socket.destroy(); server.close(); };
  process.once('SIGTERM', stop); process.once('SIGINT', stop);
}

if (process.argv[1] && /(?:^|\/)remote-neko-sidecar\.js$/u.test(process.argv[1])) {
  try { startSidecar(); } catch { process.stderr.write('Remote Neko sidecar configuration is invalid.\n'); process.exitCode = 1; }
}
