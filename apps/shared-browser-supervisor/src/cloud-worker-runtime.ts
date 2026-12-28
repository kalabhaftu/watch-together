import { readSharedBrowserRemoteEndpoint } from '../../../packages/contracts/shared-browser-remote.js';
import { setTimeout as delay } from 'node:timers/promises';
import type { CloudBootstrapEnrollment } from './cloud-bootstrap-enrollment.js';
import type { SharedBrowserCloudFleet } from './cloud-fleet.js';
import type { SupervisorWorkerKind, SupervisorWorkerReference, SupervisorWorkerRuntime, SupervisorWorkerStart } from './model.js';
import { RemoteWorkerClient } from './remote-worker-client.js';
import type { RemoteWorkerScope } from './remote-worker-protocol.js';

function scopeOf(input: SupervisorWorkerStart): RemoteWorkerScope {
  return { sessionId: input.sessionId, roomId: input.roomId, expiresAt: input.expiresAt, screen: input.screen };
}

/** Owns cloud allocation and enrollment for one supervisor process. */
export class CloudWorkerRuntime implements SupervisorWorkerRuntime {
  private readonly starts = new Map<string, { abort: AbortController; promise: Promise<SupervisorWorkerReference> }>();
  private readonly scopes = new Map<string, RemoteWorkerScope>();

  constructor(private readonly fleet: SharedBrowserCloudFleet, private readonly enrollment: CloudBootstrapEnrollment) {}

  ensureStarted(input: SupervisorWorkerStart, previous?: SupervisorWorkerReference): Promise<SupervisorWorkerReference> {
    const existing = this.starts.get(input.sessionId);
    if (existing) return existing.promise;
    const abort = new AbortController();
    const scope = scopeOf(input);
    this.scopes.set(input.sessionId, scope);
    const promise = this.start(input, scope, previous, abort.signal).finally(() => { this.starts.delete(input.sessionId); });
    this.starts.set(input.sessionId, { abort, promise });
    return promise;
  }

  private async start(input: SupervisorWorkerStart, scope: RemoteWorkerScope,
    previous: SupervisorWorkerReference | undefined, signal: AbortSignal): Promise<SupervisorWorkerReference> {
    signal.throwIfAborted();
    if (previous?.remote) {
      const client = new RemoteWorkerClient(this.enrollment.client(scope, previous.remote));
      await client.waitUntilAvailable(signal);
      return { ...await client.ensureStarted(input, signal), remote: previous.remote };
    }
    const allocation = await this.fleet.lookup(input.sessionId, input.cloudProfileId);
    signal.throwIfAborted();
    let userData: string | undefined;
    if (!allocation) {
      // A bootstrap can exist after a crash before the fleet reservation was written.
      // With no reservation there has been no provider create, so invalidate it first.
      await this.enrollment.revoke(input.sessionId);
      ({ userData } = await this.enrollment.prepare(scope));
    }
    signal.throwIfAborted();
    const remainingMs = Date.parse(scope.expiresAt) - Date.now();
    if (!Number.isSafeInteger(remainingMs) || remainingMs <= 0) throw new Error('Cloud worker lease has expired.');
    // Fleet reservations have a one-minute minimum. The session and certificate
    // still expire at the original deadline, and stop releases the VM sooner.
    const leaseMs = Math.min(86_400_000, Math.max(60_000, remainingMs));
    const vm = await this.fleet.acquire(input.sessionId, leaseMs, userData, input.cloudProfileId);
    signal.throwIfAborted();
    const addressDeadline = Date.now() + 120_000;
    let address: string | null = null;
    while (!address && Date.now() < addressDeadline) {
      signal.throwIfAborted();
      address = await this.fleet.privateAddress(vm, input.cloudProfileId);
      if (!address) await delay(2000, undefined, { signal });
    }
    if (!address) throw new Error('Cloud worker private address timed out.');
    await this.enrollment.bind(input.sessionId, address);
    const remote = readSharedBrowserRemoteEndpoint(await this.enrollment.wait(input.sessionId, signal));
    if (!remote) throw new Error('Cloud worker endpoint is invalid.');
    signal.throwIfAborted();
    const client = new RemoteWorkerClient(this.enrollment.client(scope, remote));
    await client.waitUntilAvailable(signal);
    return { ...await client.ensureStarted(input, signal), remote };
  }

  async isRunning(reference: SupervisorWorkerReference, input: SupervisorWorkerStart): Promise<boolean> {
    if (!reference.remote) return false;
    const scope = scopeOf(input);
    this.scopes.set(input.sessionId, scope);
    return new RemoteWorkerClient(this.enrollment.client(scope, reference.remote)).isRunning(reference, input);
  }

  async stop(sessionId: string, reference?: SupervisorWorkerReference): Promise<void> {
    const pending = this.starts.get(sessionId);
    pending?.abort.abort();
    await pending?.promise.catch(() => undefined);
    const scope = this.scopes.get(sessionId);
    if (scope && reference?.remote) {
      await new RemoteWorkerClient(this.enrollment.client(scope, reference.remote)).stop(sessionId, reference).catch(() => undefined);
    }
    // Keep enrollment and the session slot until the provider confirms deletion.
    await this.fleet.release(sessionId);
    await this.enrollment.revoke(sessionId);
    this.scopes.delete(sessionId);
  }
}

/** Persisted worker kind routes recovery even when the default changes. */
export class RoutedWorkerRuntime implements SupervisorWorkerRuntime {
  constructor(private readonly local: SupervisorWorkerRuntime, private readonly cloud: CloudWorkerRuntime | null) {}
  private forKind(kind: SupervisorWorkerKind): SupervisorWorkerRuntime {
    if (kind === 'local') return this.local;
    if (!this.cloud) throw new Error('Cloud worker configuration is required for recovery.');
    return this.cloud;
  }
  ensureStarted(input: SupervisorWorkerStart, previous?: SupervisorWorkerReference, kind: SupervisorWorkerKind = 'local') {
    return this.forKind(kind).ensureStarted(input, previous, kind);
  }
  isRunning(reference: SupervisorWorkerReference, input: SupervisorWorkerStart) {
    return this.forKind(reference.remote ? 'cloud' : 'local').isRunning(reference, input);
  }
  stop(sessionId: string, reference?: SupervisorWorkerReference, kind: SupervisorWorkerKind = reference?.remote ? 'cloud' : 'local') {
    return this.forKind(kind).stop(sessionId, reference, kind);
  }
}
