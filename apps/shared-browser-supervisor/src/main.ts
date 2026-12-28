import { createSupervisorHttpsServer } from './https-server.js';
import { loadSupervisorServerConfiguration } from './server-config.js';
import { JsonSupervisorSessionStore } from './session-state-store.js';
import { SupervisorSessionService } from './supervisor-session-service.js';
import { loadNekoDockerWorkerConfiguration, NekoDockerWorkerRuntime } from './docker-worker-runtime.js';
import { WorkerStartError } from './worker-start-error.js';
import { SupervisorHealth } from './supervisor-health.js';
import { loadCloudFleetConfiguration } from './cloud-fleet-config.js';
import { SharedBrowserCloudFleet } from './cloud-fleet.js';
import { loadCloudBootstrapConfiguration } from './cloud-bootstrap-config.js';
import { CloudBootstrapEnrollment } from './cloud-bootstrap-enrollment.js';
import { CloudWorkerRuntime, RoutedWorkerRuntime } from './cloud-worker-runtime.js';

const RECONCILE_INTERVAL_MS = 5_000;
const CLOUD_RECONCILE_INTERVAL_MS = 60_000;

async function start(): Promise<void> {
  const serverConfiguration = loadSupervisorServerConfiguration();
  const store = new JsonSupervisorSessionStore(serverConfiguration.stateFilePath);
  let cloudFleet: SharedBrowserCloudFleet | null = null;
  let cloudEnrollment: CloudBootstrapEnrollment | null = null;
  try {
    await store.initialize();

    const workerConfiguration = loadNekoDockerWorkerConfiguration();
    if (serverConfiguration.maxSessions !== workerConfiguration.maxWorkers) {
      throw new Error('Shared browser worker capacity configuration does not match.');
    }
    const workers = new NekoDockerWorkerRuntime(workerConfiguration);
    await workers.preflight();
    const cloudConfig = await loadCloudFleetConfiguration();
    if (cloudConfig) {
      if (serverConfiguration.maxSessions > cloudConfig.maxVms) throw new Error('Cloud worker capacity is below supervisor capacity.');
      cloudEnrollment = await CloudBootstrapEnrollment.open(await loadCloudBootstrapConfiguration());
      cloudFleet = await SharedBrowserCloudFleet.open(cloudConfig);
    }
    const cloudWorkers = cloudFleet && cloudEnrollment ? new CloudWorkerRuntime(cloudFleet, cloudEnrollment) : null;
    const sessions = new SupervisorSessionService(
      store, new RoutedWorkerRuntime(workers, cloudWorkers), serverConfiguration.maxSessions,
      workerConfiguration.workerScreen, cloudWorkers ? 'cloud' : 'local',
      cloudFleet?.publicProfiles() ?? { profiles: [] },
    );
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

    let cloudTask = Promise.resolve();
    let cloudReconciling = false;
    const reconcileCloud = () => {
      if (!cloudFleet || cloudReconciling) return;
      cloudReconciling = true;
      cloudTask = cloudFleet.reconcile().then(({ untracked }) => {
        if (untracked > 0) process.stderr.write('Cloud fleet has untracked resources; operator review is required.\n');
      }).catch(() => {
        process.stderr.write('Cloud fleet reconciliation failed. Check private configuration and provider availability.\n');
      }).finally(() => { cloudReconciling = false; });
    };
    reconcileCloud();
    const cloudReconciliation = cloudFleet ? setInterval(reconcileCloud, CLOUD_RECONCILE_INTERVAL_MS) : null;
    cloudReconciliation?.unref();

    process.stdout.write(`Shared-browser supervisor listening on ${serverConfiguration.bindHost}:${serverConfiguration.port}.\n`);
    let shuttingDown = false;
    const shutdown = () => {
      if (shuttingDown) return;
      shuttingDown = true;
      clearInterval(reconciliation);
      if (cloudReconciliation) clearInterval(cloudReconciliation);
      server.close(() => {
        void Promise.allSettled([reconciliationTask, cloudTask]).then(async () => {
          await sessions.shutdownPendingCloudStarts();
          await cloudFleet?.close();
          await cloudEnrollment?.close();
          await store.close();
        }).finally(() => {
          process.exitCode = 0;
        });
      });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  } catch (error) {
    await cloudFleet?.close().catch(() => undefined);
    await cloudEnrollment?.close().catch(() => undefined);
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
