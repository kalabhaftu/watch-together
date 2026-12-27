import {
  MAX_SHARED_BROWSER_ACTIVITY_BATCH_SIZE,
  type SharedBrowserActivityLeaseEntry,
} from '../../../packages/contracts/shared-browser-activity.js';
import { WatchGrantClient } from './watch-grant-client.js';
import type { GatewaySessionRegistry } from './session-registry.js';

const REPORT_INTERVAL_MS = 15_000;

export class SharedBrowserActivityReporter {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopped = true;
  private running = false;
  private currentRun: Promise<void> = Promise.resolve();
  private reportedActive = new Set<string>();
  private readonly pendingConnections = new Map<string, number>();
  private operationTail: Promise<void> = Promise.resolve();

  constructor(
    private readonly gatewayInstanceId: string,
    private readonly grants: WatchGrantClient,
    private readonly sessions: GatewaySessionRegistry,
  ) {}

  start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.currentRun = this.reportAndSchedule();
  }

  /** Keep a session active while a validated WebSocket handshake is in progress. */
  async activateSession(sessionId: string): Promise<() => Promise<void>> {
    this.pendingConnections.set(sessionId, (this.pendingConnections.get(sessionId) ?? 0) + 1);
    const releasePending = () => {
      const remaining = (this.pendingConnections.get(sessionId) ?? 1) - 1;
      if (remaining > 0) this.pendingConnections.set(sessionId, remaining);
      else this.pendingConnections.delete(sessionId);
    };
    try {
      await this.enqueue(async () => {
        await this.grants.recordActivity({
          gatewayInstanceId: this.gatewayInstanceId,
          activities: [{ sessionId, active: true }],
        });
        this.reportedActive.add(sessionId);
      });
    } catch (error) {
      releasePending();
      throw error;
    }
    let released = false;
    return async () => {
      if (released) return;
      released = true;
      releasePending();
      // Another connection may still be active or awaiting its handshake.
      await this.reportCurrentState();
    };
  }

  async stop(): Promise<void> {
    this.stopped = true;
    if (this.timer !== undefined) clearTimeout(this.timer);
    this.timer = undefined;
    await this.currentRun;
    await this.reportCurrentState();
  }

  private async reportAndSchedule(): Promise<void> {
    if (this.stopped || this.running) return;
    this.running = true;
    try {
      await this.reportCurrentState();
    } finally {
      this.running = false;
      if (!this.stopped) {
        this.timer = setTimeout(() => {
          this.currentRun = this.reportAndSchedule();
        }, REPORT_INTERVAL_MS);
        this.timer.unref?.();
      }
    }
  }

  private async reportCurrentState(): Promise<void> {
    await this.enqueue(async () => this.sendCurrentState());
  }

  private async sendCurrentState(): Promise<void> {
    const currentActive = new Set(this.sessions.activeSessionIds());
    for (const sessionId of this.pendingConnections.keys()) currentActive.add(sessionId);
    const changes: SharedBrowserActivityLeaseEntry[] = [
      ...[...currentActive].sort().map((sessionId) => ({ sessionId, active: true })),
      ...[...this.reportedActive]
        .filter((sessionId) => !currentActive.has(sessionId))
        .sort()
        .map((sessionId) => ({ sessionId, active: false })),
    ];

    let complete = true;
    for (let offset = 0; offset < changes.length; offset += MAX_SHARED_BROWSER_ACTIVITY_BATCH_SIZE) {
      const activities = changes.slice(offset, offset + MAX_SHARED_BROWSER_ACTIVITY_BATCH_SIZE);
      try {
        await this.grants.recordActivity({ gatewayInstanceId: this.gatewayInstanceId, activities });
      } catch {
        complete = false;
      }
    }
    if (complete) this.reportedActive = currentActive;
  }

  private enqueue(operation: () => Promise<void>): Promise<void> {
    const current = this.operationTail.then(operation, operation);
    this.operationTail = current.catch(() => undefined);
    return current;
  }
}
