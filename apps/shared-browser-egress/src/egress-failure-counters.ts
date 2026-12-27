export type EgressFailure = 'capacity' | 'request' | 'destination' | 'policy' | 'dns' | 'upstream';

export class EgressFailureCounters {
  private counts: Record<EgressFailure, number> = { capacity: 0, request: 0, destination: 0, policy: 0, dns: 0, upstream: 0 };

  record = (failure: EgressFailure): void => {
    this.counts[failure] = Math.min(this.counts[failure] + 1, Number.MAX_SAFE_INTEGER);
  };

  flush(): Partial<Record<EgressFailure, number>> | null {
    const nonzero = Object.entries(this.counts).filter(([, count]) => count > 0);
    this.counts = { capacity: 0, request: 0, destination: 0, policy: 0, dns: 0, upstream: 0 };
    return nonzero.length ? Object.fromEntries(nonzero) : null;
  }
}
