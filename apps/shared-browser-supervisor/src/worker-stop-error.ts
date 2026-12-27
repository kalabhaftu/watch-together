const STOP_STAGES = ['daemon', 'inspect', 'container-stop', 'container-remove', 'policy', 'network',
  'network-inspect', 'network-identity', 'network-disconnect', 'network-remove', 'unknown'] as const;
type StopStage = typeof STOP_STAGES[number];

export class WorkerStopError extends Error {
  readonly dockerStatus: number | undefined;

  constructor(readonly stage: StopStage, status?: number) {
    super('Shared browser worker cleanup failed.');
    this.name = 'WorkerStopError';
    this.dockerStatus = Number.isInteger(status) && status! >= 100 && status! <= 599 ? status : undefined;
  }
}

export async function atWorkerStopStage<T>(stage: StopStage, operation: () => T | Promise<T>): Promise<T> {
  try { return await operation(); }
  catch (error) {
    if (error instanceof WorkerStopError) throw error;
    throw new WorkerStopError(stage);
  }
}

const lastLogged = new Map<StopStage, number>();

export function logWorkerStopFailure(error: unknown): void {
  const failure = error instanceof WorkerStopError ? error : new WorkerStopError('unknown');
  const now = Date.now();
  if (now - (lastLogged.get(failure.stage) ?? 0) < 60_000) return;
  lastLogged.set(failure.stage, now);
  console.error(JSON.stringify({ event: 'shared_browser_worker_stop_failed', stage: failure.stage,
    ...(failure.dockerStatus === undefined ? {} : { dockerStatus: failure.dockerStatus }) }));
}
