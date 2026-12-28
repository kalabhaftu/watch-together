import { AsyncLocalStorage } from 'node:async_hooks';
import { DockerEngineClient } from './docker-engine-client.js';
import { hasRequiredBrowserExtensions } from './docker-extension-readiness.js';
import { DockerPolicyVolumeManager } from './docker-policy-volume.js';
import { workerHostMappings, workerHostsMatch } from './docker-worker-hosts.js';
import { NEKO_IMAGE_COMMAND, NEKO_WORKER_COMMAND } from './neko-worker-start-command.js';
import {
  DockerSessionNetworkManager,
  networkHasAlias,
  networkHasExactMembers,
  type SessionNetwork,
  type TrustedServices,
} from './docker-session-network.js';
import {
  NEKO_IMAGE,
  WORKER_LABEL,
  type DockerRecord,
  type NekoDockerWorkerConfiguration,
  invalidConfiguration,
  isContainerId,
  isRecord,
  loadNekoDockerWorkerConfiguration,
  policyVolumeName,
  sessionNetworkName,
  validateNekoDockerWorkerConfiguration,
  workerEnvironment,
  workerName,
  workerUnavailable,
} from './docker-worker-config.js';
import type {
  SupervisorWorkerReference,
  SupervisorWorkerRuntime,
  SupervisorWorkerStart,
} from './model.js';
import { atWorkerStartStage, WorkerCapacityError, WorkerStartError } from './worker-start-error.js';
import { atWorkerStopStage, logWorkerStopFailure, WorkerStopError } from './worker-stop-error.js';
import { atWorkerHealthStage, logWorkerHealthFailure, requireWorkerHealth, WorkerHealthError } from './worker-health-error.js';

const API = '/v1.45';
const DOCKER_RUNTIME = 'runsc';
const MAX_DOCKER_REQUEST_MS = 15_000;
const START_BUDGET_MS = 29_000;
const PREFLIGHT_BUDGET_MS = 25_000;
const HEALTH_TIMEOUT_MS = 22_000;
const HEALTH_POLL_MS = 1_000;
const GIB = 1024 ** 3;
const NANO_CPUS_PER_CPU = 1_000_000_000;
// Supervisord starts as root and drops privileges for Neko's desktop processes.
const WORKER_CAPABILITIES = Object.freeze(['CHOWN', 'SETUID', 'SETGID', 'KILL']);
const WORKER_TMPFS = Object.freeze({
  '/home/neko': 'rw,nosuid,nodev,size=1g,mode=0700,uid=1000,gid=1000',
  '/tmp/runtime-neko': 'rw,nosuid,nodev,size=32m,mode=0700,uid=1000,gid=1000',
  '/tmp': 'rw,nosuid,nodev,size=512m,mode=1777',
  '/var/tmp': 'rw,nosuid,nodev,size=128m,mode=1777',
  '/var/log/neko': 'rw,nosuid,nodev,size=256m,mode=0755',
  '/run': 'rw,nosuid,nodev,size=64m,mode=0755',
});

type DockerInspect = DockerRecord & {
  Id?: unknown;
  Name?: unknown;
  Config?: DockerRecord;
  HostConfig?: DockerRecord;
  State?: DockerRecord;
  Mounts?: unknown;
  NetworkSettings?: DockerRecord;
};

export { loadNekoDockerWorkerConfiguration, type NekoDockerWorkerConfiguration };

export class NekoDockerWorkerRuntime implements SupervisorWorkerRuntime {
  private readonly configuration: NekoDockerWorkerConfiguration;
  private readonly docker: DockerEngineClient;
  private readonly networks: DockerSessionNetworkManager;
  private readonly policyVolumes: DockerPolicyVolumeManager;
  private readonly deadline = new AsyncLocalStorage<number>();
  private pinnedImageConfig: DockerRecord | null = null;
  private queue: Promise<unknown> = Promise.resolve();

  constructor(configuration: NekoDockerWorkerConfiguration) {
    validateNekoDockerWorkerConfiguration(configuration);
    this.configuration = Object.freeze({
      ...configuration,
      turnFrontendUrls: Object.freeze([...configuration.turnFrontendUrls]),
      turnBackendUrls: Object.freeze([...configuration.turnBackendUrls]),
      turnStaticAuthSecret: Buffer.from(configuration.turnStaticAuthSecret),
    });
    this.docker = new DockerEngineClient(this.configuration.socketPath, () => this.remainingBudget());
    this.networks = new DockerSessionNetworkManager(this.docker, this.configuration);
    this.policyVolumes = new DockerPolicyVolumeManager(this.docker, this.configuration);
  }

  preflight(): Promise<void> {
    return this.withBudget(PREFLIGHT_BUDGET_MS, async () => {
      const availableCpus = await this.assertDaemonReady();
      if (availableCpus === null || this.configuration.workerCpus > availableCpus) {
        throw new WorkerStartError('configuration');
      }
      await this.assertPinnedImage();
      await this.networks.resolveTrustedServices();
    });
  }

  ensureStarted(input: SupervisorWorkerStart): Promise<SupervisorWorkerReference> {
    return this.exclusive(() => this.withBudget(START_BUDGET_MS, () => this.startWorker(input)));
  }

  isRunning(reference: SupervisorWorkerReference, session: SupervisorWorkerStart): Promise<boolean> {
    return atWorkerHealthStage('runtime', () => this.withBudget(START_BUDGET_MS, async () => {
      requireWorkerHealth(isContainerId(reference.containerId), 'container');
      await atWorkerHealthStage('daemon', () => this.assertDaemonReady());
      await atWorkerHealthStage('image', () => this.assertPinnedImage());
      const inspect = await atWorkerHealthStage('container', () => this.inspectById(reference.containerId));
      requireWorkerHealth(inspect, 'container');
      const labels = containerLabels(inspect);
      requireWorkerHealth(labels && labels[WORKER_LABEL.session] === session.sessionId.toLowerCase() && isRunningWorker(inspect), 'container');
      const network = await atWorkerHealthStage('network', async () => {
        const services = await this.networks.resolveTrustedServices();
        return this.networks.verifySessionNetwork(session.sessionId, services, reference.containerId);
      });
      await atWorkerHealthStage('policy', () => this.policyVolumes.verify(session.sessionId));
      requireWorkerHealth(this.validateWorker(inspect, session, network), 'configuration');
      requireWorkerHealth(isHealthy(inspect), 'health');
      await atWorkerHealthStage('policy', () => this.policyVolumes.verifyMountedPolicy(reference.containerId));
      requireWorkerHealth(await atWorkerHealthStage('extensions', () => hasRequiredBrowserExtensions(this.docker, reference.containerId)), 'extensions');
      return true;
    }));
  }

  stop(sessionId: string, reference?: SupervisorWorkerReference): Promise<void> {
    return this.exclusive(() => this.withBudget(START_BUDGET_MS, async () => {
      if (!isSharedSessionId(sessionId)) throw invalidConfiguration();
      await atWorkerStopStage('daemon', () => this.assertDaemonReady());
      const byReference = reference && isContainerId(reference.containerId)
        ? await atWorkerStopStage('inspect', () => this.inspectById(reference.containerId))
        : null;
      // Recovery may retain an old ID after Docker recreated the named worker.
      // Check the managed name too before removing its network or policy volume.
      const inspect = byReference ?? await atWorkerStopStage('inspect', () => this.inspectByName(workerName(sessionId)));
      if (inspect) {
        const id = containerId(inspect);
        const labels = containerLabels(inspect);
        if (
          inspect.Name !== `/${workerName(sessionId)}` || !labels ||
          labels[WORKER_LABEL.managed] !== 'v1' || labels[WORKER_LABEL.kind] !== 'neko-worker' ||
          labels[WORKER_LABEL.session] !== sessionId.toLowerCase()
        ) throw new WorkerStopError('inspect');
        if (isRecord(inspect.State) && inspect.State.Running === true) {
          const stopped = await atWorkerStopStage('container-stop', () => this.request('POST', `${API}/containers/${id}/stop?t=10`));
          if (![204, 304, 404].includes(stopped.status)) throw new WorkerStopError('container-stop', stopped.status);
        }
        const removed = await atWorkerStopStage('container-remove', () => this.request('DELETE', `${API}/containers/${id}?force=1&v=0`));
        if (![204, 404].includes(removed.status)) throw new WorkerStopError('container-remove', removed.status);
      }
      // Once the worker is gone, revoke its network even if policy-volume cleanup fails.
      // Attempt both resources and keep the session stopping until both are confirmed gone.
      let cleanupFailure: unknown;
      try { await atWorkerStopStage('network', () => this.networks.removeSessionNetwork(sessionId)); }
      catch (error) { cleanupFailure = error; }
      try { await atWorkerStopStage('policy', () => this.policyVolumes.remove(sessionId)); }
      catch (error) {
        if (cleanupFailure) logWorkerStopFailure(error);
        else cleanupFailure = error;
      }
      if (cleanupFailure) throw cleanupFailure;
    })).catch((error: unknown) => { logWorkerStopFailure(error); throw error; });
  }

  private async startWorker(input: SupervisorWorkerStart): Promise<SupervisorWorkerReference> {
    const env = await atWorkerStartStage('configuration', () => workerEnvironment(this.configuration, input));
    await atWorkerStartStage('preflight', () => this.preflight());
    const inspect = await atWorkerStartStage('inspect', () => this.inspectByName(workerName(input.sessionId)));
    const stopped = inspect !== null && isStoppedWorker(inspect);
    if (inspect && !stopped && !isRunningWorker(inspect)) throw new WorkerStartError('inspect');
    const services = await atWorkerStartStage('network', () => this.networks.resolveTrustedServices());
    let network = await atWorkerStartStage('network', () => this.networks.ensureSessionNetwork(
      input.sessionId,
      services,
      inspect ? containerId(inspect) : undefined,
      stopped,
    ));
    await atWorkerStartStage('policy', () => this.policyVolumes.ensure(input.sessionId));

    if (inspect) {
      const id = this.validateWorker(inspect, input, network, stopped);
      if (!id) throw new WorkerStartError('inspect');
      if (stopped) {
        await this.startContainer(id);
        network = await atWorkerStartStage('network', () => this.refreshNetwork(input.sessionId, services, id));
      }
      await atWorkerStartStage('health', () => this.waitUntilHealthy(id, input, network));
      return { containerId: id };
    }

    if (await atWorkerStartStage('capacity', () => this.countManagedWorkers()) >= this.configuration.maxWorkers) {
      throw new WorkerCapacityError();
    }
    await atWorkerStartStage('policy', () => this.policyVolumes.seed(input.sessionId));
    const created = await atWorkerStartStage('create', () => this.request(
      'POST', `${API}/containers/create?name=${encodeURIComponent(workerName(input.sessionId))}`,
      this.workerConfiguration(input, env, network),
    ));
    if (created.status === 409) {
      const raced = await atWorkerStartStage('inspect', () => this.inspectByName(workerName(input.sessionId)));
      if (!raced) throw new WorkerStartError('inspect', created.status);
      const id = await atWorkerStartStage('inspect', () => containerId(raced));
      const racedStopped = isStoppedWorker(raced);
      if (!racedStopped && !isRunningWorker(raced)) throw new WorkerStartError('inspect');
      network = await atWorkerStartStage('network', () => this.networks.ensureSessionNetwork(input.sessionId, services, id, racedStopped));
      if (!this.validateWorker(raced, input, network, racedStopped)) throw new WorkerStartError('inspect');
      if (racedStopped) {
        await this.startContainer(id);
      }
      network = await atWorkerStartStage('network', () => this.refreshNetwork(input.sessionId, services, id));
      await atWorkerStartStage('health', () => this.waitUntilHealthy(id, input, network));
      return { containerId: id };
    }
    if (created.status !== 201 || !isRecord(created.body) || !isContainerId(created.body.Id)) {
      throw new WorkerStartError('create', created.status);
    }
    const id = created.body.Id;
    await this.startContainer(id);
    network = await atWorkerStartStage('network', () => this.refreshNetwork(input.sessionId, services, id));
    await atWorkerStartStage('health', () => this.waitUntilHealthy(id, input, network));
    return { containerId: id };
  }

  private async startContainer(id: string): Promise<void> {
    const started = await atWorkerStartStage('start', () => this.request('POST', `${API}/containers/${id}/start`));
    if (started.status !== 204 && started.status !== 304) throw new WorkerStartError('start', started.status);
  }

  private workerConfiguration(input: SupervisorWorkerStart, env: string[], sessionNetwork: SessionNetwork): DockerRecord {
    const sessionId = input.sessionId.toLowerCase();
    const roomId = input.roomId.toLowerCase();
    const alias = `neko-${sessionId}.shared-browser.internal`;
    const network = sessionNetworkName(this.configuration, sessionId);
    return {
      Image: NEKO_IMAGE,
      Hostname: `neko-${sessionId}`,
      User: '0:0',
      Cmd: [...NEKO_WORKER_COMMAND],
      Healthcheck: this.workerHealthcheck(),
      Env: env,
      Labels: {
        [WORKER_LABEL.managed]: 'v1', [WORKER_LABEL.kind]: 'neko-worker',
        [WORKER_LABEL.session]: sessionId, [WORKER_LABEL.room]: roomId, [WORKER_LABEL.image]: NEKO_IMAGE,
      },
      HostConfig: {
        Runtime: DOCKER_RUNTIME,
        NetworkMode: network,
        ExtraHosts: workerHostMappings(sessionNetwork),
        PublishAllPorts: false,
        PortBindings: {},
        Privileged: false,
        CapDrop: ['ALL'],
        CapAdd: [...WORKER_CAPABILITIES],
        SecurityOpt: ['no-new-privileges:true'],
        ReadonlyRootfs: true,
        PidsLimit: 512,
        Memory: 4 * GIB,
        MemorySwap: 4 * GIB,
        NanoCpus: this.configuration.workerCpus * NANO_CPUS_PER_CPU,
        ShmSize: 2 * GIB,
        IpcMode: 'private',
        PidMode: '',
        UTSMode: '',
        Tmpfs: WORKER_TMPFS,
        Mounts: [{
          Type: 'volume', Source: policyVolumeName(sessionId), Target: '/etc/chromium/policies/managed',
          ReadOnly: true, VolumeOptions: { NoCopy: true },
        }],
        RestartPolicy: { Name: 'no' },
      },
      NetworkingConfig: { EndpointsConfig: { [network]: { Aliases: [alias] } } },
    };
  }

  private validateWorker(
    inspect: DockerInspect,
    input: SupervisorWorkerStart,
    network: SessionNetwork,
    allowStoppedWorker = false,
  ): string | null {
    const id = isContainerId(inspect.Id) ? inspect.Id : null;
    const config = inspect.Config;
    const host = inspect.HostConfig;
    const labels = containerLabels(inspect);
    const settings = inspect.NetworkSettings;
    const attachedNetworks = isRecord(settings) && isRecord(settings.Networks) ? settings.Networks : null;
    const workerEndpoint = attachedNetworks?.[network.name];
    const stopped = allowStoppedWorker && isStoppedWorker(inspect);
    const workerNetworkMatches = isRecord(workerEndpoint) && (
      workerEndpoint.NetworkID === network.inspect.Id ||
      (stopped && (workerEndpoint.NetworkID === '' || workerEndpoint.NetworkID === null || workerEndpoint.NetworkID === undefined))
    );
    const membersMatch = networkHasExactMembers(network.inspect, network.expectedIds, id ?? undefined) ||
      (stopped && networkHasExactMembers(network.inspect, network.expectedIds));
    const networkPorts = isRecord(settings) ? settings.Ports : null;
    const imageConfig = this.pinnedImageConfig;
    if (
      !id || !config || !host || !labels || inspect.Name !== `/${workerName(input.sessionId)}` ||
      config.Image !== NEKO_IMAGE || config.User !== '0:0' ||
      config.Hostname !== `neko-${input.sessionId.toLowerCase()}` || !imageConfig ||
      !sameJson(config.Entrypoint, imageConfig.Entrypoint) || !sameJson(config.Cmd, NEKO_WORKER_COMMAND) ||
      !sameJson(config.Healthcheck, this.workerHealthcheck()) || !environmentMatches(config.Env, imageConfig.Env, workerEnvironment(this.configuration, input)) ||
      labels[WORKER_LABEL.managed] !== 'v1' || labels[WORKER_LABEL.kind] !== 'neko-worker' ||
      labels[WORKER_LABEL.session] !== input.sessionId.toLowerCase() || labels[WORKER_LABEL.room] !== input.roomId.toLowerCase() ||
      labels[WORKER_LABEL.image] !== NEKO_IMAGE || host.Runtime !== DOCKER_RUNTIME ||
      host.NetworkMode !== network.name || host.Privileged !== false || host.ReadonlyRootfs !== true ||
      host.PublishAllPorts !== false || host.Memory !== 4 * GIB || host.MemorySwap !== 4 * GIB ||
      host.NanoCpus !== this.configuration.workerCpus * NANO_CPUS_PER_CPU || host.PidsLimit !== 512 || host.ShmSize !== 2 * GIB ||
      host.IpcMode !== 'private' || host.PidMode !== '' || host.UTSMode !== '' ||
      !isRecord(host.RestartPolicy) || host.RestartPolicy.Name !== 'no' ||
      !sameJson(host.Tmpfs, WORKER_TMPFS) ||
      !Array.isArray(host.CapDrop) || host.CapDrop.length !== 1 || host.CapDrop[0] !== 'ALL' ||
      !sameCapabilities(host.CapAdd) || !Array.isArray(host.SecurityOpt) || host.SecurityOpt.length !== 1 ||
      host.SecurityOpt[0] !== 'no-new-privileges:true' || !emptyOrNull(host.PortBindings) ||
      !emptyOrNull(host.Binds) || !emptyOrNull(host.VolumesFrom) || !emptyOrNull(host.Devices) ||
      !emptyOrNull(host.DeviceRequests) || !emptyOrNull(host.Links) || !workerHostsMatch(host.ExtraHosts, network) ||
      !emptyOrNull(host.Dns) || !emptyOrNull(host.DnsSearch) || !emptyOrNull(host.Sysctls) ||
      hasPublishedHostPorts(networkPorts) || !this.policyVolumes.hasExpectedMount(inspect, input.sessionId) ||
      !attachedNetworks || Object.keys(attachedNetworks).length !== 1 || !isRecord(workerEndpoint) ||
      !workerNetworkMatches || !membersMatch ||
      !networkHasAlias(workerEndpoint, `neko-${input.sessionId.toLowerCase()}.shared-browser.internal`)
    ) return null;
    return id;
  }

  private async waitUntilHealthy(id: string, input: SupervisorWorkerStart, network: SessionNetwork): Promise<void> {
    const deadline = Date.now() + HEALTH_TIMEOUT_MS;
    let pendingStage: 'health' | 'extensions' = 'health';
    try {
      while (Date.now() < deadline) {
        const inspect = await this.inspectById(id);
        requireWorkerHealth(inspect, 'container');
        requireWorkerHealth(this.validateWorker(inspect, input, network), 'configuration');
        const state = inspect.State;
        requireWorkerHealth(isRecord(state) && state.Running === true, 'container');
        if (isHealthy(inspect)) {
          await atWorkerHealthStage('policy', () => this.policyVolumes.verifyMountedPolicy(id));
          pendingStage = 'extensions';
          if (await hasRequiredBrowserExtensions(this.docker, id)) return;
        }
        const health = state.Health;
        requireWorkerHealth(isRecord(health) && health.Status !== 'unhealthy', 'health');
        await new Promise((resolve) => setTimeout(resolve, Math.min(HEALTH_POLL_MS, this.remainingBudget())));
      }
      throw new WorkerHealthError(pendingStage);
    } catch (error) {
      logWorkerHealthFailure(error);
      throw error;
    }
  }

  private workerHealthcheck(): DockerRecord {
    const healthcheck = this.pinnedImageConfig?.Healthcheck;
    if (!isRecord(healthcheck) || !Array.isArray(healthcheck.Test)) throw workerUnavailable();
    // Keep the pinned image's health command, but poll within the startup budget.
    return {
      ...healthcheck,
      Interval: 1_000_000_000,
      StartInterval: 1_000_000_000,
      Timeout: 3_000_000_000,
      StartPeriod: 15_000_000_000,
      Retries: 5,
    };
  }

  private async refreshNetwork(sessionId: string, services: TrustedServices, workerId: string): Promise<SessionNetwork> {
    return this.networks.ensureSessionNetwork(sessionId, services, workerId);
  }

  private async assertDaemonReady(): Promise<number | null> {
    const reply = await this.request('GET', `${API}/info`);
    if (reply.status !== 200 || !isRecord(reply.body)) throw new WorkerStartError('preflight', reply.status);
    const securityOptions = Array.isArray(reply.body.SecurityOptions) ? reply.body.SecurityOptions : [];
    const runtimes = isRecord(reply.body.Runtimes) ? reply.body.Runtimes : null;
    const runsc = runtimes && isRecord(runtimes[DOCKER_RUNTIME]) ? runtimes[DOCKER_RUNTIME] : null;
    if (
      !securityOptions.some((option) => typeof option === 'string' && /^name=rootless(?:,|$)/u.test(option)) ||
      !runsc || typeof runsc.path !== 'string' || !runsc.path.startsWith('/')
    ) throw workerUnavailable();
    const cpus = reply.body.NCPU;
    return typeof cpus === 'number' && Number.isSafeInteger(cpus) && cpus > 0 ? cpus : null;
  }

  private async assertPinnedImage(): Promise<void> {
    const reply = await this.request('GET', `${API}/images/${encodeURIComponent(NEKO_IMAGE)}/json`);
    if (reply.status !== 200 || !isRecord(reply.body) || !Array.isArray(reply.body.RepoDigests)) {
      throw new WorkerStartError('preflight', reply.status);
    }
    const at = NEKO_IMAGE.indexOf('@');
    const tagEnd = NEKO_IMAGE.slice(0, at).lastIndexOf(':');
    const repository = NEKO_IMAGE.slice(0, tagEnd);
    if (!reply.body.RepoDigests.includes(`${repository}@${NEKO_IMAGE.slice(at + 1)}`)) throw workerUnavailable();
    const config = isRecord(reply.body.Config) ? reply.body.Config : null;
    const healthcheck = config && isRecord(config.Healthcheck) ? config.Healthcheck : null;
    if (!config || !emptyOrNull(config.Entrypoint) || !sameJson(config.Cmd, NEKO_IMAGE_COMMAND) ||
      !healthcheck || !Array.isArray(healthcheck.Test) || healthcheck.Test.length < 2) {
      throw workerUnavailable();
    }
    this.pinnedImageConfig = config;
  }

  private async countManagedWorkers(): Promise<number> {
    const filters = encodeURIComponent(JSON.stringify({
      label: [`${WORKER_LABEL.managed}=v1`, `${WORKER_LABEL.kind}=neko-worker`],
    }));
    const reply = await this.request('GET', `${API}/containers/json?all=1&filters=${filters}`);
    if (reply.status !== 200 || !Array.isArray(reply.body)) throw new WorkerStartError('capacity', reply.status);
    return reply.body.filter((entry) => isRecord(entry) && isRecord(entry.Labels) &&
      entry.Labels[WORKER_LABEL.managed] === 'v1' && entry.Labels[WORKER_LABEL.kind] === 'neko-worker').length;
  }

  private async inspectByName(name: string): Promise<DockerInspect | null> {
    const reply = await this.request('GET', `${API}/containers/${encodeURIComponent(name)}/json`);
    if (reply.status === 404) return null;
    if (reply.status !== 200 || !isRecord(reply.body)) throw new WorkerStartError('inspect', reply.status);
    return reply.body as DockerInspect;
  }

  private async inspectById(id: string): Promise<DockerInspect | null> {
    const reply = await this.request('GET', `${API}/containers/${encodeURIComponent(id)}/json`);
    if (reply.status === 404) return null;
    if (reply.status !== 200 || !isRecord(reply.body)) throw new WorkerStartError('inspect', reply.status);
    return reply.body as DockerInspect;
  }

  private request(method: string, path: string, payload?: unknown, contentType = 'application/json') {
    const timeoutMs = Math.min(MAX_DOCKER_REQUEST_MS, this.remainingBudget());
    if (timeoutMs < 1) return Promise.reject(workerUnavailable());
    return this.docker.request(method, path, payload, contentType, timeoutMs);
  }

  private remainingBudget(): number {
    const deadline = this.deadline.getStore();
    return deadline === undefined ? MAX_DOCKER_REQUEST_MS : Math.max(0, deadline - Date.now());
  }

  private withBudget<T>(budgetMs: number, operation: () => Promise<T>): Promise<T> {
    if (this.deadline.getStore() !== undefined) return operation();
    return this.deadline.run(Date.now() + budgetMs, operation);
  }

  private exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const next = this.queue.then(operation, operation);
    this.queue = next.then(() => undefined, () => undefined);
    return next;
  }
}

function containerId(inspect: DockerInspect): string {
  if (!isContainerId(inspect.Id)) throw workerUnavailable();
  return inspect.Id;
}

function containerLabels(inspect: DockerInspect): DockerRecord | null {
  return isRecord(inspect.Config) && isRecord(inspect.Config.Labels) ? inspect.Config.Labels : null;
}

function isHealthy(inspect: DockerInspect): boolean {
  return isRecord(inspect.State) && inspect.State.Running === true &&
    isRecord(inspect.State.Health) && inspect.State.Health.Status === 'healthy';
}

function isStoppedWorker(inspect: DockerInspect): boolean {
  const state = inspect.State;
  return isRecord(state) && state.Running === false && (state.Status === 'created' || state.Status === 'exited') &&
    state.Dead !== true && state.Restarting !== true && state.Paused !== true;
}

function isRunningWorker(inspect: DockerInspect): boolean {
  const state = inspect.State;
  return isRecord(state) && state.Running === true && state.Status === 'running' &&
    state.Dead !== true && state.Restarting !== true && state.Paused !== true;
}

function isSharedSessionId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu.test(value);
}

function environmentMatches(actual: unknown, imageDefaults: unknown, requested: readonly string[]): boolean {
  if (!Array.isArray(actual) || !actual.every((entry) => typeof entry === 'string')) return false;
  if (!Array.isArray(imageDefaults) || !imageDefaults.every((entry) => typeof entry === 'string')) return false;
  const expectedMap = new Map<string, string>();
  for (const entry of imageDefaults as string[]) {
    const split = entry.indexOf('=');
    if (split > 0) expectedMap.set(entry.slice(0, split), entry.slice(split + 1));
  }
  for (const entry of requested) {
    const split = entry.indexOf('=');
    expectedMap.set(entry.slice(0, split), entry.slice(split + 1));
  }
  const actualMap = new Map<string, string>();
  for (const entry of actual as string[]) {
    const split = entry.indexOf('=');
    if (split > 0) actualMap.set(entry.slice(0, split), entry.slice(split + 1));
  }
  return expectedMap.size === actualMap.size && [...expectedMap].every(([key, value]) => actualMap.get(key) === value);
}

function emptyOrNull(value: unknown): boolean {
  return value === null || value === undefined ||
    (Array.isArray(value) && value.length === 0) ||
    (isRecord(value) && Object.keys(value).length === 0);
}

function sameCapabilities(value: unknown): boolean {
  if (!Array.isArray(value) || value.length !== WORKER_CAPABILITIES.length) return false;
  // Docker may normalize capability names with the CAP_ prefix or reorder them.
  const actual = new Set(value.map((entry) => typeof entry === 'string' ? entry.replace(/^CAP_/u, '') : ''));
  return WORKER_CAPABILITIES.every((capability) => actual.has(capability));
}

function hasPublishedHostPorts(value: unknown): boolean {
  if (emptyOrNull(value)) return false;
  if (!isRecord(value)) return true;
  return Object.values(value).some((bindings) =>
    bindings !== null && bindings !== undefined && (!Array.isArray(bindings) || bindings.length > 0));
}

function sameJson(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) && left.length === right.length &&
      left.every((value, index) => sameJson(value, right[index]));
  }
  if (!isRecord(left) || !isRecord(right)) return false;
  const keys = Object.keys(left);
  return keys.length === Object.keys(right).length && keys.every((key) =>
    Object.hasOwn(right, key) && sameJson(left[key], right[key]));
}
