import {
  readSharedBrowserControllerRequest,
  readSharedBrowserJoinResponse,
  readSharedBrowserOptionsResponse,
  readSharedBrowserSessionResponse,
  readSharedBrowserStartRequest,
  type SharedBrowserControllerRequest,
  type SharedBrowserOptionsResponse,
  type SharedBrowserJoinResponse,
  type SharedBrowserScreenPreset,
  type SharedBrowserSession,
  type SharedBrowserSessionResponse,
  type SharedBrowserStartRequest,
} from '../../../../../../packages/contracts/shared-browser';
import {
  readSharedBrowserCloudProfilesResponse,
  type SharedBrowserCloudProfilesResponse,
} from '../../../../../../packages/contracts/shared-browser-cloud-profiles';
import {
  readSharedBrowserScreenPresetsResponse,
  type SharedBrowserScreenPresetsResponse,
} from '../../../../../../packages/contracts/shared-browser-screen-presets';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Public staging requests have exceeded 15 seconds on a slow connection.
const STATUS_TIMEOUT_MS = 45_000;
// The API can wait up to 30 seconds for the worker supervisor.
const MUTATION_TIMEOUT_MS = 45_000;

export class SharedBrowserRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'SharedBrowserRequestError';
  }
}

function assertRoomId(roomId: string): void {
  if (!UUID_PATTERN.test(roomId)) throw new SharedBrowserRequestError('This room link is invalid.', 400);
}

function assertSessionId(sessionId: string): void {
  if (!UUID_PATTERN.test(sessionId)) throw new SharedBrowserRequestError('The shared browser session is invalid.', 400);
}

function sessionPath(roomId: string, sessionId?: string): string {
  const base = `/api/rooms/${encodeURIComponent(roomId)}/shared-browser/session`;
  return sessionId ? `${base}/${encodeURIComponent(sessionId)}` : base;
}

async function requestJson(
  path: string,
  method: 'GET' | 'PUT' | 'POST' | 'DELETE',
  body?: unknown,
): Promise<{ status: number; payload: unknown }> {
  let response: Response;
  const signal = AbortSignal.timeout(method === 'GET' ? STATUS_TIMEOUT_MS : MUTATION_TIMEOUT_MS);
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
  } catch {
    throw new SharedBrowserRequestError(signal.aborted
      ? 'The shared browser request timed out. Try again shortly.'
      : 'The shared browser service could not be reached. Try again shortly.', 0);
  }

  let payload: unknown = null;
  if (response.status !== 204) {
    try {
      payload = await response.json();
    } catch {
      if (response.ok) throw new SharedBrowserRequestError('The shared browser service returned an unexpected response.', 502);
    }
  }

  if (!response.ok) {
    const message =
      typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
        ? payload.message
        : 'The shared browser request could not be completed.';
    throw new SharedBrowserRequestError(message, response.status);
  }
  return { status: response.status, payload };
}

function readSessionResponse(payload: unknown, roomId: string, expectedSessionId?: string): SharedBrowserSessionResponse {
  const response = readSharedBrowserSessionResponse(payload);
  if (!response || (response.session && (
    response.session.roomId !== roomId.toLowerCase() ||
    (expectedSessionId !== undefined && response.session.id !== expectedSessionId.toLowerCase())
  ))) {
    throw new SharedBrowserRequestError('The shared browser service returned invalid session details.', 502);
  }
  return response;
}

export async function loadSharedBrowserSession(roomId: string): Promise<SharedBrowserSessionResponse | null> {
  assertRoomId(roomId);
  try {
    const result = await requestJson(sessionPath(roomId), 'GET');
    return readSessionResponse(result.payload, roomId);
  } catch (error) {
    if (error instanceof SharedBrowserRequestError && error.status === 404) return null;
    throw error;
  }
}

export async function loadSharedBrowserOptions(roomId: string): Promise<SharedBrowserOptionsResponse> {
  assertRoomId(roomId);
  const result = await requestJson(`/api/rooms/${encodeURIComponent(roomId)}/shared-browser/options`, 'GET');
  const options = readSharedBrowserOptionsResponse(result.payload);
  if (!options) throw new SharedBrowserRequestError('The shared browser returned invalid options.', 502);
  return options;
}

export async function loadSharedBrowserCloudProfiles(roomId: string): Promise<SharedBrowserCloudProfilesResponse> {
  assertRoomId(roomId);
  const result = await requestJson(`/api/rooms/${encodeURIComponent(roomId)}/shared-browser/cloud-profiles`, 'GET');
  const profiles = readSharedBrowserCloudProfilesResponse(result.payload);
  if (!profiles) throw new SharedBrowserRequestError('The shared browser returned invalid cloud profiles.', 502);
  return profiles;
}

export async function loadSharedBrowserScreenPresets(roomId: string): Promise<SharedBrowserScreenPresetsResponse> {
  assertRoomId(roomId);
  const result = await requestJson(`/api/rooms/${encodeURIComponent(roomId)}/shared-browser/screen-presets`, 'GET');
  const presets = readSharedBrowserScreenPresetsResponse(result.payload);
  if (!presets) throw new SharedBrowserRequestError('The shared browser returned invalid display options.', 502);
  return presets;
}

export async function startSharedBrowserSession(
  roomId: string,
  screen: SharedBrowserScreenPreset | undefined,
  requestId: string,
  durationSeconds?: number,
  cloudProfileId?: string,
): Promise<SharedBrowserSession> {
  assertRoomId(roomId);
  const request: SharedBrowserStartRequest | null = readSharedBrowserStartRequest({
    requestId,
    ...(screen ? { screen } : {}),
    ...(durationSeconds !== undefined ? { durationSeconds } : {}),
    ...(cloudProfileId !== undefined ? { cloudProfileId } : {}),
  });
  if (!request) throw new SharedBrowserRequestError('Could not create a valid shared browser request.', 400);
  const result = await requestJson(sessionPath(roomId), 'PUT', request);
  const response = readSessionResponse(result.payload, roomId);
  if (!response.session) throw new SharedBrowserRequestError('The shared browser did not start.', 502);
  return response.session;
}

export async function joinSharedBrowserSession(roomId: string, sessionId: string): Promise<SharedBrowserJoinResponse> {
  assertRoomId(roomId);
  assertSessionId(sessionId);
  const result = await requestJson(`${sessionPath(roomId, sessionId)}/join-credential`, 'POST');
  const join = readSharedBrowserJoinResponse(result.payload);
  const expectedGatewayPath = `/shared-browser/rooms/${roomId.toLowerCase()}/sessions/${sessionId.toLowerCase()}`;
  if (!join || join.gatewayPath !== expectedGatewayPath || Date.parse(join.expiresAt) <= Date.now()) {
    throw new SharedBrowserRequestError('The shared browser returned invalid connection details.', 502);
  }
  return join;
}

export async function updateSharedBrowserController(
  roomId: string,
  session: SharedBrowserSession,
  targetUserId: string | null,
): Promise<SharedBrowserSession> {
  assertRoomId(roomId);
  assertSessionId(session.id);
  const request: SharedBrowserControllerRequest | null = readSharedBrowserControllerRequest({
    targetUserId,
    expectedRevision: session.revision,
  });
  if (!request) throw new SharedBrowserRequestError('Choose a valid shared browser controller.', 400);
  const result = await requestJson(`${sessionPath(roomId, session.id)}/controller`, 'PUT', request);
  const response = readSessionResponse(result.payload, roomId, session.id);
  if (!response.session) throw new SharedBrowserRequestError('The controller assignment could not be updated.', 502);
  return response.session;
}

export async function stopSharedBrowserSession(roomId: string, sessionId: string): Promise<void> {
  assertRoomId(roomId);
  assertSessionId(sessionId);
  const result = await requestJson(sessionPath(roomId, sessionId), 'DELETE');
  const response = readSessionResponse(result.payload, roomId, sessionId);
  if (!response.session || response.session.id !== sessionId.toLowerCase() || response.session.status !== 'ended') {
    throw new SharedBrowserRequestError('The shared browser did not stop.', 502);
  }
}
