import { createHash } from 'node:crypto';
import { archiveChromeProxyPolicy, buildChromeProxyPolicy } from './chrome-proxy-policy.js';
import { matchesPolicyArchive } from './docker-policy-content.js';
import { DockerEngineClient } from './docker-engine-client.js';
import {
  NEKO_IMAGE,
  POLICY_DIRECTORY,
  WORKER_LABEL,
  type DockerRecord,
  type NekoDockerWorkerConfiguration,
  isContainerId,
  isRecord,
  policySeederName,
  policyVolumeName,
  workerUnavailable,
} from './docker-worker-config.js';
import { WorkerStartError } from './worker-start-error.js';

const API = '/v1.45';

export class DockerPolicyVolumeManager {
  private readonly configuration: NekoDockerWorkerConfiguration;
  private readonly docker: DockerEngineClient;

  constructor(docker: DockerEngineClient, configuration: NekoDockerWorkerConfiguration) {
    this.docker = docker;
    this.configuration = configuration;
  }

  async ensure(sessionId: string): Promise<void> {
    const name = policyVolumeName(sessionId);
    const wantedHash = this.policyDigest();
    let volume = await this.inspectVolume(name);
    if (!volume) {
      const created = await this.docker.request('POST', `${API}/volumes/create`, {
        Name: name,
        Driver: 'local',
        Labels: {
          [WORKER_LABEL.managed]: 'v1',
          [WORKER_LABEL.kind]: 'policy-volume',
          [WORKER_LABEL.session]: sessionId.toLowerCase(),
          [WORKER_LABEL.policyHash]: wantedHash,
        },
      });
      if (created.status !== 201 || !isRecord(created.body)) throw new WorkerStartError('policy', created.status);
      volume = created.body;
    }
    this.requireCurrentVolume(volume, sessionId);
  }

  /** Unlike ensure, this never recreates a volume during a health check. */
  async verify(sessionId: string): Promise<void> {
    const volume = await this.inspectVolume(policyVolumeName(sessionId));
    if (!volume) throw workerUnavailable();
    this.requireCurrentVolume(volume, sessionId);
  }

  private requireCurrentVolume(volume: DockerRecord, sessionId: string): void {
    if (!this.validManagedVolume(volume, sessionId) ||
      labelsOf(volume)?.[WORKER_LABEL.policyHash] !== this.policyDigest()) {
      throw workerUnavailable();
    }
  }

  async seed(sessionId: string): Promise<void> {
    const volumeName = policyVolumeName(sessionId);
    const name = policySeederName(sessionId);
    const existing = await this.inspectByName(name);
    if (existing) {
      await this.removeSeederContainer(existing, sessionId);
    }

    const created = await this.docker.request('POST', `${API}/containers/create?name=${encodeURIComponent(name)}`, {
      Image: NEKO_IMAGE,
      User: '0:0',
      Entrypoint: ['/usr/bin/sleep'],
      Cmd: ['infinity'],
      Labels: {
        [WORKER_LABEL.managed]: 'v1',
        [WORKER_LABEL.kind]: 'policy-seeder',
        [WORKER_LABEL.session]: sessionId.toLowerCase(),
      },
      HostConfig: {
        Runtime: 'runsc',
        NetworkMode: 'none',
        PublishAllPorts: false,
        PortBindings: {},
        Privileged: false,
        CapDrop: ['ALL'],
        SecurityOpt: ['no-new-privileges:true'],
        ReadonlyRootfs: true,
        PidsLimit: 16,
        Memory: 64 * 1024 ** 2,
        MemorySwap: 64 * 1024 ** 2,
        NanoCpus: 100_000_000,
        ShmSize: 64 * 1024 ** 2,
        IpcMode: 'private',
        Mounts: [{
          Type: 'volume',
          Source: volumeName,
          Target: '/policy',
          VolumeOptions: { NoCopy: true },
        }],
        RestartPolicy: { Name: 'no' },
      },
    });
    if (created.status !== 201 || !isRecord(created.body) || !isContainerId(created.body.Id)) {
      throw new WorkerStartError('policy', created.status);
    }
    const id = created.body.Id;
    try {
      const started = await this.docker.request('POST', `${API}/containers/${id}/start`);
      if (started.status !== 204) throw new WorkerStartError('policy', started.status);
      const inspect = await this.inspectById(id);
      if (!inspect || !isRecord(inspect.State) || inspect.State.Running !== true) throw workerUnavailable();
      const archived = await this.docker.request(
        'PUT', `${API}/containers/${id}/archive?path=%2Fpolicy`,
        archiveChromeProxyPolicy(this.configuration.egressProxyUrl),
        'application/x-tar',
      );
      if (archived.status !== 200) throw new WorkerStartError('policy', archived.status);
    } finally {
      const inspect = await this.inspectById(id).catch(() => null);
      if (inspect) await this.removeSeederContainer(inspect, sessionId);
    }
  }

  hasExpectedMount(inspect: DockerRecord, sessionId: string): boolean {
    if (!Array.isArray(inspect.Mounts) || inspect.Mounts.length !== 1) return false;
    const mount = inspect.Mounts[0];
    return isRecord(mount) && mount.Type === 'volume' && mount.Name === policyVolumeName(sessionId) &&
      mount.Destination === POLICY_DIRECTORY && mount.RW === false;
  }

  /** A volume label describes the intended policy, but does not prove its contents. */
  async verifyMountedPolicy(containerId: string): Promise<void> {
    if (!isContainerId(containerId)) throw workerUnavailable();
    const path = encodeURIComponent(`${POLICY_DIRECTORY}/policies.json`);
    const reply = await this.docker.request(
      'GET', `${API}/containers/${containerId}/archive?path=${path}`,
      undefined, 'application/json', undefined, 'bytes',
    );
    if (reply.status !== 200 ||
      !matchesPolicyArchive(reply.body, buildChromeProxyPolicy(this.configuration.egressProxyUrl))) {
      throw workerUnavailable();
    }
  }

  async remove(sessionId: string): Promise<void> {
    const seeder = await this.inspectByName(policySeederName(sessionId));
    if (seeder) {
      await this.removeSeederContainer(seeder, sessionId);
    }
    const name = policyVolumeName(sessionId);
    const volume = await this.inspectVolume(name);
    if (!volume) return;
    if (!this.validManagedVolume(volume, sessionId)) throw workerUnavailable();
    const removed = await this.docker.request('DELETE', `${API}/volumes/${encodeURIComponent(name)}`);
    if (removed.status !== 204 && removed.status !== 404) throw workerUnavailable();
  }

  private policyDigest(): string {
    return createHash('sha256').update(archiveChromeProxyPolicy(this.configuration.egressProxyUrl)).digest('hex');
  }

  private validManagedVolume(volume: DockerRecord, sessionId: string): boolean {
    const labels = labelsOf(volume);
    const digest = labels?.[WORKER_LABEL.policyHash];
    return volume.Name === policyVolumeName(sessionId) && volume.Driver === 'local' && !!labels &&
      labels[WORKER_LABEL.managed] === 'v1' && labels[WORKER_LABEL.kind] === 'policy-volume' &&
      labels[WORKER_LABEL.session] === sessionId.toLowerCase() &&
      typeof digest === 'string' && /^[a-f0-9]{64}$/u.test(digest);
  }

  private validSeeder(inspect: DockerRecord, sessionId: string): boolean {
    const config = isRecord(inspect.Config) ? inspect.Config : null;
    const labels = config && isRecord(config.Labels) ? config.Labels : null;
    const mounts = Array.isArray(inspect.Mounts) ? inspect.Mounts : [];
    const mount = mounts.length === 1 && isRecord(mounts[0]) ? mounts[0] : null;
    return inspect.Name === `/${policySeederName(sessionId)}` && !!labels &&
      labels[WORKER_LABEL.managed] === 'v1' && labels[WORKER_LABEL.kind] === 'policy-seeder' &&
      labels[WORKER_LABEL.session] === sessionId.toLowerCase() && !!config && config.Image === NEKO_IMAGE &&
      !!mount && mount.Type === 'volume' && mount.Name === policyVolumeName(sessionId) &&
      mount.Destination === '/policy' && mount.RW === true;
  }

  private async removeSeederContainer(inspect: DockerRecord, sessionId: string): Promise<void> {
    if (!this.validSeeder(inspect, sessionId)) throw workerUnavailable();
    const id = isContainerId(inspect.Id) ? inspect.Id : null;
    if (!id) throw workerUnavailable();
    if (isRecord(inspect.State) && inspect.State.Running === true) {
      const stopped = await this.docker.request('POST', `${API}/containers/${id}/stop?t=2`);
      if (stopped.status !== 204 && stopped.status !== 304 && stopped.status !== 404) throw workerUnavailable();
    }
    const removed = await this.docker.request('DELETE', `${API}/containers/${id}?force=1&v=0`);
    if (removed.status !== 204 && removed.status !== 404) throw workerUnavailable();
  }

  private async inspectByName(name: string): Promise<DockerRecord | null> {
    const reply = await this.docker.request('GET', `${API}/containers/${encodeURIComponent(name)}/json`);
    if (reply.status === 404) return null;
    if (reply.status !== 200 || !isRecord(reply.body)) throw workerUnavailable();
    return reply.body;
  }

  private async inspectById(id: string): Promise<DockerRecord | null> {
    const reply = await this.docker.request('GET', `${API}/containers/${encodeURIComponent(id)}/json`);
    if (reply.status === 404) return null;
    if (reply.status !== 200 || !isRecord(reply.body)) throw workerUnavailable();
    return reply.body;
  }

  private async inspectVolume(name: string): Promise<DockerRecord | null> {
    const reply = await this.docker.request('GET', `${API}/volumes/${encodeURIComponent(name)}`);
    if (reply.status === 404) return null;
    if (reply.status !== 200 || !isRecord(reply.body)) throw workerUnavailable();
    return reply.body;
  }
}

function labelsOf(value: DockerRecord): DockerRecord | null {
  return isRecord(value.Labels) ? value.Labels : null;
}
