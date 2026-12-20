import { DockerEngineClient } from './docker-engine-client.js';
import {
  EGRESS_NETWORK_ALIAS,
  EGRESS_POLICY_LABEL_VALUE,
  GATEWAY_CONTRACT_LABEL_VALUE,
  GATEWAY_NETWORK_ALIAS,
  TURN_NETWORK_ALIAS,
  TURN_POLICY_LABEL_VALUE,
  WORKER_LABEL,
  type DockerRecord,
  type NekoDockerWorkerConfiguration,
  isContainerId,
  isRecord,
  safeDockerName,
  sessionNetworkName,
  workerUnavailable,
} from './docker-worker-config.js';

const API = '/v1.45';

export type DockerContainerInspect = DockerRecord & {
  Id?: unknown;
  Name?: unknown;
  Config?: DockerRecord;
  State?: DockerRecord;
  NetworkSettings?: DockerRecord;
};

export type TrustedServices = Readonly<{
  gateway: DockerContainerInspect;
  egress: DockerContainerInspect;
  turn: DockerContainerInspect;
}>;

export type SessionNetwork = Readonly<{
  name: string;
  inspect: DockerRecord;
  expectedIds: ReadonlySet<string>;
}>;

export class DockerSessionNetworkManager {
  private readonly configuration: NekoDockerWorkerConfiguration;
  private readonly docker: DockerEngineClient;

  constructor(docker: DockerEngineClient, configuration: NekoDockerWorkerConfiguration) {
    this.docker = docker;
    this.configuration = configuration;
  }

  async resolveTrustedServices(): Promise<TrustedServices> {
    const [gateway, egress, turn] = await Promise.all([
      this.inspectTrusted(this.configuration.gatewayContainerName, 'gateway'),
      this.inspectTrusted(this.configuration.egressProxyContainerName, 'egress-proxy'),
      this.inspectTrusted(this.configuration.turnContainerName, 'turn'),
    ]);
    const gatewayLabels = containerLabels(gateway);
    const egressLabels = containerLabels(egress);
    // Docker labels identify the trusted deployment endpoints. They do not prove the proxy's
    // DNS-pinning or host-firewall behavior; deployment review must verify those externally.
    const turnLabels = containerLabels(turn);
    if (
      !gatewayLabels || gatewayLabels[WORKER_LABEL.gatewayContract] !== GATEWAY_CONTRACT_LABEL_VALUE ||
      !egressLabels || egressLabels[WORKER_LABEL.egressPolicy] !== EGRESS_POLICY_LABEL_VALUE ||
      egressLabels[WORKER_LABEL.egressUrl] !== this.configuration.egressProxyUrl ||
      !turnLabels || turnLabels[WORKER_LABEL.turnPolicy] !== TURN_POLICY_LABEL_VALUE
    ) throw workerUnavailable();
    return { gateway, egress, turn };
  }

  async ensureSessionNetwork(sessionId: string, services: TrustedServices, workerId?: string): Promise<SessionNetwork> {
    const name = sessionNetworkName(this.configuration, sessionId);
    if (!safeDockerName(name) || name.length > 63) throw workerUnavailable();
    const expectedIds = new Set([containerId(services.gateway), containerId(services.egress), containerId(services.turn)]);
    let inspect = await this.inspectNetwork(name);
    if (!inspect) {
      const created = await this.docker.request('POST', `${API}/networks/create`, {
        Name: name,
        Driver: 'bridge',
        Internal: true,
        EnableIPv6: false,
        Attachable: false,
        CheckDuplicate: true,
        Labels: {
          [WORKER_LABEL.managed]: 'v1',
          [WORKER_LABEL.kind]: 'session-network',
          [WORKER_LABEL.session]: sessionId.toLowerCase(),
        },
      });
      if (created.status !== 201) throw workerUnavailable();
      inspect = await this.inspectNetwork(name);
    }
    if (!inspect || !this.validNetworkIdentity(inspect, name, sessionId)) throw workerUnavailable();
    for (const [service, alias] of [
      [services.gateway, GATEWAY_NETWORK_ALIAS],
      [services.egress, EGRESS_NETWORK_ALIAS],
      [services.turn, TURN_NETWORK_ALIAS],
    ] as const) {
      const id = containerId(service);
      const endpoint = networkEndpoint(inspect, id);
      if (!endpoint) {
        const connected = await this.docker.request('POST', `${API}/networks/${encodeURIComponent(name)}/connect`, {
          Container: id,
          EndpointConfig: { Aliases: [alias] },
        });
        if (connected.status !== 200) throw workerUnavailable();
        inspect = await this.inspectNetwork(name);
      } else if (!networkHasAlias(endpoint, alias)) {
        throw workerUnavailable();
      }
      if (!inspect) throw workerUnavailable();
    }
    if (!networkHasExactMembers(inspect, expectedIds, workerId)) throw workerUnavailable();
    return { name, inspect, expectedIds };
  }

  async removeSessionNetwork(sessionId: string): Promise<void> {
    const name = sessionNetworkName(this.configuration, sessionId);
    const inspect = await this.inspectNetwork(name);
    if (!inspect) return;
    if (!this.validNetworkIdentity(inspect, name, sessionId)) throw workerUnavailable();
    const memberIds = isRecord(inspect.Containers) ? Object.keys(inspect.Containers) : [];
    const configuredServices = [
      [this.configuration.gatewayContainerName, 'gateway'],
      [this.configuration.egressProxyContainerName, 'egress-proxy'],
      [this.configuration.turnContainerName, 'turn'],
    ] as const;
    const allowedIds = new Set<string>();
    for (const [nameValue, role] of configuredServices) {
      const service = await this.inspectByName(nameValue);
      if (!service) continue;
      const labels = containerLabels(service);
      const id = optionalContainerId(service);
      if (!labels || !id || labels[WORKER_LABEL.managed] !== 'trusted-v1' || labels[WORKER_LABEL.role] !== role) {
        throw workerUnavailable();
      }
      allowedIds.add(id);
    }
    if (memberIds.length > 3 || memberIds.some((id) => !allowedIds.has(id))) throw workerUnavailable();
    const removed = await this.docker.request('DELETE', `${API}/networks/${encodeURIComponent(name)}`);
    if (removed.status !== 204 && removed.status !== 404) throw workerUnavailable();
  }

  private async inspectTrusted(name: string, role: string): Promise<DockerContainerInspect> {
    const inspect = await this.inspectByName(name);
    const labels = inspect ? containerLabels(inspect) : null;
    if (
      !inspect || !labels || !optionalContainerId(inspect) || inspect.Name !== `/${name}` ||
      labels[WORKER_LABEL.role] !== role || labels[WORKER_LABEL.managed] !== 'trusted-v1' || !healthy(inspect)
    ) throw workerUnavailable();
    return inspect;
  }

  private validNetworkIdentity(inspect: DockerRecord, name: string, sessionId: string): boolean {
    const labels = isRecord(inspect.Labels) ? inspect.Labels : null;
    return inspect.Name === name && inspect.Driver === 'bridge' && inspect.Internal === true &&
      inspect.EnableIPv6 === false && inspect.Attachable === false && inspect.Ingress !== true &&
      inspect.ConfigOnly !== true && !!labels && labels[WORKER_LABEL.managed] === 'v1' &&
      labels[WORKER_LABEL.kind] === 'session-network' && labels[WORKER_LABEL.session] === sessionId.toLowerCase();
  }

  private async inspectNetwork(name: string): Promise<DockerRecord | null> {
    const reply = await this.docker.request('GET', `${API}/networks/${encodeURIComponent(name)}`);
    if (reply.status === 404) return null;
    if (reply.status !== 200 || !isRecord(reply.body)) throw workerUnavailable();
    return reply.body;
  }

  private async inspectByName(name: string): Promise<DockerContainerInspect | null> {
    const reply = await this.docker.request('GET', `${API}/containers/${encodeURIComponent(name)}/json`);
    if (reply.status === 404) return null;
    if (reply.status !== 200 || !isRecord(reply.body)) throw workerUnavailable();
    return reply.body as DockerContainerInspect;
  }
}

export function networkHasExactMembers(network: DockerRecord, expectedIds: ReadonlySet<string>, workerId?: string): boolean {
  const containers = isRecord(network.Containers) ? network.Containers : null;
  if (!containers) return expectedIds.size === 0 && workerId === undefined;
  const expected = new Set(expectedIds);
  if (workerId) expected.add(workerId);
  const actual = Object.keys(containers);
  return actual.length === expected.size && actual.every((id) => expected.has(id));
}

export function networkHasAlias(endpoint: DockerRecord, alias: string): boolean {
  return Array.isArray(endpoint.Aliases) && endpoint.Aliases.includes(alias);
}

function networkEndpoint(network: DockerRecord, id: string): DockerRecord | null {
  const containers = isRecord(network.Containers) ? network.Containers : null;
  const endpoint = containers?.[id];
  return isRecord(endpoint) ? endpoint : null;
}

function containerLabels(inspect: DockerContainerInspect): DockerRecord | null {
  return isRecord(inspect.Config) && isRecord(inspect.Config.Labels) ? inspect.Config.Labels : null;
}

function optionalContainerId(inspect: DockerContainerInspect): string | null {
  return isContainerId(inspect.Id) ? inspect.Id : null;
}

function containerId(inspect: DockerContainerInspect): string {
  const id = optionalContainerId(inspect);
  if (!id) throw workerUnavailable();
  return id;
}

function healthy(inspect: DockerContainerInspect): boolean {
  const state = inspect.State;
  return isRecord(state) && state.Running === true && isRecord(state.Health) && state.Health.Status === 'healthy';
}
