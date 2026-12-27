const HEALTH_STAGES = ['runtime', 'daemon', 'image', 'container', 'network', 'configuration', 'health', 'policy', 'extensions'] as const;
type WorkerHealthStage = typeof HEALTH_STAGES[number];

export class WorkerHealthError extends Error {
  constructor(readonly stage: WorkerHealthStage) {
    super('Shared browser worker health verification failed.');
    this.name = 'WorkerHealthError';
  }
}

export async function atWorkerHealthStage<T>(stage: WorkerHealthStage, operation: () => T | Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) { throw error instanceof WorkerHealthError ? error : new WorkerHealthError(stage); }
}

export function requireWorkerHealth(condition: unknown, stage: WorkerHealthStage): asserts condition {
  if (!condition) throw new WorkerHealthError(stage);
}

const lastLogged = new Map<WorkerHealthStage, number>();

export function logWorkerHealthFailure(error: unknown): void {
  const stage = error instanceof WorkerHealthError ? error.stage : 'runtime';
  const now = Date.now();
  if (now - (lastLogged.get(stage) ?? 0) < 60_000) return;
  lastLogged.set(stage, now);
  console.error(JSON.stringify({ event: 'shared_browser_worker_health_failed', stage }));
}
