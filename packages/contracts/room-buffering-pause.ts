export type RoomBufferingPausePolicy = { enabled: boolean; canManage: boolean };
export type BufferingPauseRequest = { expectedRevision: number };

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRoomBufferingPausePolicy(value: unknown): RoomBufferingPausePolicy | null {
  if (!record(value) || Object.keys(value).length !== 2 ||
    typeof value.enabled !== 'boolean' || typeof value.canManage !== 'boolean') return null;
  return { enabled: value.enabled, canManage: value.canManage };
}

export function readBufferingPauseSetting(value: unknown): { enabled: boolean } | null {
  if (!record(value) || Object.keys(value).length !== 1 || typeof value.enabled !== 'boolean') return null;
  return { enabled: value.enabled };
}

export function readBufferingPauseRequest(value: unknown): BufferingPauseRequest | null {
  if (!record(value) || Object.keys(value).length !== 1 || typeof value.expectedRevision !== 'number' ||
    !Number.isSafeInteger(value.expectedRevision) || value.expectedRevision < 1 ||
    value.expectedRevision > 2_147_483_646) return null;
  return { expectedRevision: value.expectedRevision };
}

export function readBufferingPauseResult(value: unknown): { paused: boolean } | null {
  if (!record(value) || Object.keys(value).length !== 1 || typeof value.paused !== 'boolean') return null;
  return { paused: value.paused };
}
