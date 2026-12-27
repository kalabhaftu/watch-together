import { createServer } from 'node:http';
import type { Socket } from 'node:net';
import { loadEgressConfiguration } from './config.js';
import { ProxyHandler } from './proxy-handler.js';
import { EgressFailureCounters } from './egress-failure-counters.js';

const configuration = loadEgressConfiguration();
const failures = new EgressFailureCounters();
const proxy = new ProxyHandler(configuration, failures.record);
const reportInterval = setInterval(() => {
  const counts = failures.flush();
  if (counts) process.stderr.write(JSON.stringify({ event: 'shared-browser-egress-failures', counts }) + '\n');
}, 60_000);
reportInterval.unref();
const server = createServer({ maxHeaderSize: 16 * 1024 }, (request, response) => proxy.handleRequest(request, response));
server.maxHeadersCount = 64;
server.maxConnections = configuration.maxConnections + 16;
server.headersTimeout = 12_000;
server.requestTimeout = 120_000;
server.keepAliveTimeout = 1_000;
server.on('connect', (request, socket, head) => proxy.handleConnect(request, socket as Socket, head));
server.on('upgrade', (request, socket, head) => proxy.handleUpgrade(request, socket as Socket, head));
server.on('clientError', (_error, socket) => {
  if (!socket.destroyed) socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
});
server.on('error', () => {
  // Intentionally avoid logging remote addresses, request targets, headers, or socket errors.
  process.exitCode = 1;
});
server.listen(configuration.port, configuration.bindHost, () => {
  process.stdout.write(`Shared browser egress proxy listening on ${configuration.bindHost}:${configuration.port}.\n`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close(() => process.exit(0));
    const timer = setTimeout(() => process.exit(1), 5_000);
    timer.unref();
  });
}
