import { randomUUID } from 'node:crypto';
import { SharedBrowserActivityReporter } from './activity-reporter.js';
import { SharedBrowserGrantReconciler } from './grant-reconciler.js';
import { createSharedBrowserHttpGateway } from './http-gateway.js';
import { loadGatewayConfiguration } from './config.js';
import { SharedBrowserSupervisorLeaseClient } from './supervisor-lease-client.js';
import { WatchGrantClient } from './watch-grant-client.js';
import { GatewaySessionRegistry } from './session-registry.js';

async function listen(server: ReturnType<typeof createSharedBrowserHttpGateway>, host: string, port: number): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error) => {
      server.off('listening', onListening);
      reject(error);
    };
    const onListening = () => {
      server.off('error', onError);
      resolve();
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen(port, host);
  });
}

async function close(server: ReturnType<typeof createSharedBrowserHttpGateway>): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

async function startGateway(): Promise<void> {
  const configuration = loadGatewayConfiguration();
  const grants = new WatchGrantClient({
    apiUrl: configuration.api.url,
    bearerToken: configuration.api.token,
    ca: configuration.api.ca,
    timeoutMs: configuration.api.timeoutMs,
  });
  const leases = new SharedBrowserSupervisorLeaseClient(configuration.supervisor);
  const sessions = new GatewaySessionRegistry({
    identitySecret: configuration.identitySecret,
    leases,
    maxConnections: configuration.maxConnections,
    remote: configuration.remote,
  });
  const gatewayInstanceId = randomUUID();
  const activity = new SharedBrowserActivityReporter(gatewayInstanceId, grants, sessions);
  const reconciler = new SharedBrowserGrantReconciler(grants, sessions);
  const server = createSharedBrowserHttpGateway({
    publicOrigin: configuration.publicOrigin,
    grants,
    sessions,
    activity,
  });
  server.headersTimeout = 10_000;
  server.requestTimeout = 10_000;
  await listen(server, configuration.bindHost, configuration.port);
  reconciler.start();
  activity.start();

  let stopping: Promise<void> | undefined;
  const shutdown = () => {
    if (stopping) return;
    stopping = (async () => {
      await reconciler.stop();
      await sessions.closeAll();
      await activity.stop();
      await close(server);
    })();
    void stopping.catch(() => {
      process.exitCode = 1;
    });
  };
  process.once('SIGTERM', shutdown);
  process.once('SIGINT', shutdown);
  server.on('error', () => {
    process.exitCode = 1;
    shutdown();
  });
}

void startGateway().catch(() => {
  console.error('Shared browser gateway could not start. Check the private service configuration.');
  process.exitCode = 1;
});
