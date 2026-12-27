const START_STAGES = [
  'configuration', 'preflight', 'inspect', 'network', 'policy', 'capacity', 'create', 'start', 'health', 'session',
] as const;

type WorkerStartStage = typeof START_STAGES[number];

export class WorkerStartError extends Error {
  readonly dockerStatus: number | undefined;

  constructor(readonly stage: WorkerStartStage, dockerStatus?: number) {
    super('Shared browser worker startup failed.');
    this.name = 'WorkerStartError';
    this.dockerStatus = Number.isInteger(dockerStatus) && dockerStatus! >= 100 && dockerStatus! <= 599
      ? dockerStatus : undefined;
  }
}

/** The daemon reported the configured worker pool is full. */
export class WorkerCapacityError extends WorkerStartError {
  constructor() {
    super('capacity');
    this.name = 'WorkerCapacityError';
  }
}

export async function atWorkerStartStage<T>(stage: WorkerStartStage, operation: () => T | Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof WorkerStartError) throw error;
    throw new WorkerStartError(stage);
  }
}

export function logWorkerStartFailure(error: unknown): void {
  const failure = error instanceof WorkerStartError ? error : new WorkerStartError('session');
  console.error(JSON.stringify({
    event: 'shared_browser_worker_start_failed',
    stage: failure.stage,
    ...(failure.dockerStatus === undefined ? {} : { dockerStatus: failure.dockerStatus }),
  }));
}
