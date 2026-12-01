import { ROOM_PASSWORD_INVALID_CODE } from './rooms/room-password-policy';

export class RoomRequestError extends Error {
  readonly status: number;
  readonly code: 'ROOM_PASSWORD_INVALID' | null;

  constructor(message: string, status: number, code: 'ROOM_PASSWORD_INVALID' | null = null) {
    super(message);
    this.name = 'RoomRequestError';
    this.status = status;
    this.code = code;
  }
}

export async function roomRequest(
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  body?: Record<string, string | number | boolean | null>,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new RoomRequestError('The room service could not be reached. Try again shortly.', 0);
  }

  if (response.status === 204) {
    if (!response.ok) throw new RoomRequestError('The request could not be completed.', response.status);
    return null;
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    if (response.ok) throw new RoomRequestError('The room service returned an unexpected response.', 502);
  }

  if (!response.ok) {
    const code =
      typeof payload === 'object' && payload !== null && 'code' in payload && payload.code === ROOM_PASSWORD_INVALID_CODE
        ? ROOM_PASSWORD_INVALID_CODE
        : null;
    const message =
      typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
        ? payload.message
        : 'The request could not be completed.';
    throw new RoomRequestError(message, response.status, code);
  }
  return payload;
}
