import type { SharedBrowserGatewayGrant } from '../../../packages/contracts/shared-browser-gateway.js';
import { WatchGrantClient } from './watch-grant-client.js';
import type { GatewaySessionRegistry } from './session-registry.js';

const MAX_GRANTS_PER_BATCH = 50;
const REVALIDATION_INTERVAL_MS = 5_000;

function sameGrantIdentity(previous: SharedBrowserGatewayGrant, current: SharedBrowserGatewayGrant): boolean {
  return previous.roomId === current.roomId &&
    previous.sessionId === current.sessionId &&
    previous.userId === current.userId &&
    current.revision >= previous.revision &&
    Date.parse(current.expiresAt) > Date.now();
}

export class SharedBrowserGrantReconciler {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = true;
  private running = false;
  private currentRun: Promise<void> = Promise.resolve();

  constructor(
    private readonly grants: WatchGrantClient,
    private readonly sessions: GatewaySessionRegistry,
  ) {}

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.currentRun = this.reconcileAndSchedule();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    await this.currentRun;
  }

  private async reconcileAndSchedule(): Promise<void> {
    if (this.stopped || this.running) return;
    this.running = true;
    try {
      await this.reconcileActiveGrants();
    } finally {
      this.running = false;
      if (!this.stopped) {
        this.timer = setTimeout(() => {
          this.currentRun = this.reconcileAndSchedule();
        }, REVALIDATION_INTERVAL_MS);
        this.timer.unref?.();
      }
    }
  }

  private async reconcileActiveGrants(): Promise<void> {
    await this.sessions.retireIdleIdentities();
    const snapshots = this.sessions.activeGrantSnapshots();
    for (let offset = 0; offset < snapshots.length; offset += MAX_GRANTS_PER_BATCH) {
      if (this.stopped) return;
      const batch = snapshots.slice(offset, offset + MAX_GRANTS_PER_BATCH);
      let results: Array<SharedBrowserGatewayGrant | null>;
      try {
        const response = await this.grants.inspectBatch(batch.map((snapshot) => snapshot.grantToken));
        results = response.grants;
      } catch {
        await Promise.all(batch.map((snapshot) => this.sessions.revokeGrant(snapshot.grantToken).catch(() => undefined)));
        continue;
      }

      await Promise.all(batch.map(async (snapshot, index) => {
        const current = results[index] ?? null;
        if (!current || !sameGrantIdentity(snapshot.grant, current)) {
          await this.sessions.revokeGrant(snapshot.grantToken).catch(() => undefined);
          return;
        }
        try {
          await this.sessions.ensure(snapshot.grantToken, current, false);
        } catch {
          await this.sessions.revokeGrant(snapshot.grantToken).catch(() => undefined);
        }
      }));
    }
  }
}
