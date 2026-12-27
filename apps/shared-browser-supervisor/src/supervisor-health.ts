const CACHE_MS = 10_000;

/** Coalesces read-only Docker preflight checks from authenticated callers. */
export class SupervisorHealth {
  private pending: Promise<boolean> | null = null;
  private last: { ready: boolean; checkedAt: number } | null = null;

  constructor(private readonly preflight: () => Promise<void>) {}

  ready(): Promise<boolean> {
    if (this.last && Date.now() - this.last.checkedAt < CACHE_MS) return Promise.resolve(this.last.ready);
    if (!this.pending) {
      this.pending = this.preflight().then(() => true, () => false).then((ready) => {
        this.last = { ready, checkedAt: Date.now() };
        return ready;
      }).finally(() => { this.pending = null; });
    }
    return this.pending;
  }
}
