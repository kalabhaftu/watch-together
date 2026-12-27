export type DirectCallKind = 'audio' | 'video';
export type DirectCallStatus = 'ringing' | 'active' | 'ended' | 'declined' | 'missed' | 'cancelled';

export type DirectCall = {
  id: string;
  conversationId: string;
  callerId: string;
  calleeId: string;
  kind: DirectCallKind;
  status: DirectCallStatus;
  createdAt: string;
  acceptedAt: string | null;
  endedAt: string | null;
  expiresAt: string;
};

export type DirectCallStart = { requestId: string; kind: DirectCallKind };
export type DirectCallResponse = { call: DirectCall | null };
export type DirectCallList = { calls: DirectCall[] };
export type DirectCallToken = {
  call: DirectCall;
  serverUrl: string;
  roomName: string;
  token: string;
  expiresAt: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES: readonly string[] = ['ringing', 'active', 'ended', 'declined', 'missed', 'cancelled'];

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function identifier(value: unknown): value is string {
  return typeof value === 'string' && UUID.test(value);
}

export function isDirectCallId(value: unknown): value is string {
  return identifier(value);
}
function date(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 40 && Number.isFinite(Date.parse(value));
}
function kind(value: unknown): value is DirectCallKind {
  return value === 'audio' || value === 'video';
}

export function readDirectCallStart(value: unknown): DirectCallStart | null {
  if (!record(value) || Object.keys(value).some((key) => key !== 'requestId' && key !== 'kind') ||
      !identifier(value.requestId) || !kind(value.kind)) return null;
  return { requestId: value.requestId.toLowerCase(), kind: value.kind };
}

export function readDirectCall(value: unknown): DirectCall | null {
  if (!record(value) || !identifier(value.id) || !identifier(value.conversationId) ||
      !identifier(value.callerId) || !identifier(value.calleeId) || !kind(value.kind) ||
      typeof value.status !== 'string' || !STATUSES.includes(value.status) ||
      !date(value.createdAt) || !date(value.expiresAt) ||
      (value.acceptedAt !== null && !date(value.acceptedAt)) ||
      (value.endedAt !== null && !date(value.endedAt))) return null;
  return {
    id: value.id, conversationId: value.conversationId, callerId: value.callerId, calleeId: value.calleeId,
    kind: value.kind, status: value.status as DirectCallStatus, createdAt: value.createdAt,
    acceptedAt: value.acceptedAt, endedAt: value.endedAt, expiresAt: value.expiresAt,
  };
}

export function readDirectCallResponse(value: unknown): DirectCallResponse | null {
  if (!record(value)) return null;
  if (value.call === null) return { call: null };
  const call = readDirectCall(value.call);
  return call ? { call } : null;
}

export function readDirectCallList(value: unknown): { calls: DirectCall[] } | null {
  if (!record(value) || !Array.isArray(value.calls) || value.calls.length > 50) return null;
  const calls = value.calls.map(readDirectCall);
  if (!calls.every((call): call is DirectCall => call !== null && (call.status === 'ringing' || call.status === 'active')) ||
      new Set(calls.map((call) => call.id.toLowerCase())).size !== calls.length) return null;
  return { calls };
}

export function readDirectCallToken(value: unknown): DirectCallToken | null {
  if (!record(value)) return null;
  const call = readDirectCall(value.call);
  if (!call || call.status !== 'active' || typeof value.serverUrl !== 'string' ||
      typeof value.roomName !== 'string' || value.roomName !== `watch-call:${call.id}` ||
      typeof value.token !== 'string' || value.token.length < 1 || value.token.length > 8192 ||
      !date(value.expiresAt)) return null;
  try {
    const url = new URL(value.serverUrl);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'wss:' && !(local && url.protocol === 'ws:')) ||
        url.username || url.password || url.search || url.hash || url.pathname !== '/') return null;
  } catch { return null; }
  return { call, serverUrl: value.serverUrl, roomName: value.roomName, token: value.token, expiresAt: value.expiresAt };
}
