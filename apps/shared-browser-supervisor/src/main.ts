import { createSupervisorHttpsServer } from './https-server.js';
import { loadSupervisorServerConfiguration } from './server-config.js';
import { JsonSupervisorSessionStore } from './session-state-store.js';
import { SupervisorSessionService } from './supervisor-session-service.js';
import { loadNekoDockerWorkerConfiguration, NekoDockerWorkerRuntime } from './docker-worker-runtime.js';
import { WorkerStartError } from './worker-start-error.js';
import { SupervisorHealth } from './supervisor-health.js';

const RECONCILE_INTERVAL_MS = 5_000;

async function start(): Promise<void> {
  const serverConfiguration = loadSupervisorServerConfiguration();
  const store = new JsonSupervisorSessionStore(serverConfiguration.stateFilePath);
  try {
    await store.initialize();

    const workerConfiguration = loadNekoDockerWorkerConfiguration();
    if (serverConfiguration.maxSessions !== workerConfiguration.maxWorkers) {
      throw new Error('Shared browser worker capacity configuration does not match.');
    }
    const workers = new NekoDockerWorkerRuntime(workerConfiguration);
    await workers.preflight();
    const sessions = new SupervisorSessionService(store, workers, serverConfiguration.maxSessions, workerConfiguration.workerScreen);
    await sessions.reconcile();

    const server = createSupervisorHttpsServer(serverConfiguration, sessions, new SupervisorHealth(() => workers.preflight()));
    let reconciliationTask = Promise.resolve();
    let reconciling = false;
    const reconciliation = setInterval(() => {
      if (reconciling) return;
      reconciling = true;
      reconciliationTask = sessions.reconcile().catch(() => undefined).finally(() => {
        reconciling = false;
      });
    }, RECONCILE_INTERVAL_MS);
    reconciliation.unref();

    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(serverConfiguration.port, serverConfiguration.bindHost, () => {
        server.removeListener('error', reject);
        resolve();
      });
    });

    process.stdout.write(`Shared-browser supervisor listening on ${serverConfiguration.bindHost}:${serverConfiguration.port}.\n`);
    let shuttingDown = false;
    const shutdown = () => {
      if (shuttingDown) return;
      shuttingDown = true;
      clearInterval(reconciliation);
      server.close(() => {
        void reconciliationTask.finally(() => store.close()).finally(() => {
          process.exitCode = 0;
        });
      });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    await store.close().catch(() => undefined);
    throw error;
  }
}

void start().catch((error: unknown) => {
  if (error instanceof WorkerStartError && error.stage === 'configuration') {
    process.stderr.write('Shared-browser worker CPU configuration exceeds the Docker daemon capacity or could not be verified. Check SHARED_BROWSER_WORKER_CPUS.\n');
  }
  process.stderr.write('Shared-browser supervisor could not start. Check its private configuration and worker runtime.\n');
  process.exitCode = 1;
});
