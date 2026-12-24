import { isPlaybackStreamSessionId } from './room-playback';

export type RoomLiveKitSession = {
  serverUrl: string;
  roomName: string;
  token: string;
  expiresAt: string;
};

export type RoomPlaybackStreamRole = 'publisher' | 'subscriber';

export type RoomPlaybackStreamTokenRequest =
  | { role: 'publisher'; sourceFingerprint: string }
  | { role: 'subscriber'; sourceFingerprint: string; streamSessionId: string };

export type RoomPlaybackStreamStopRequest = { sourceFingerprint: string; streamSessionId: string };

export type RoomPlaybackStreamSession = RoomLiveKitSession & {
  role: RoomPlaybackStreamRole;
  sourceFingerprint: string;
  streamSessionId: string;
};

const ROOM_NAME_MAX_LENGTH = 128;
const TOKEN_MAX_LENGTH = 8_192;
const MAX_ROOM_LIVEKIT_TOKEN_TTL_MS = 10 * 60_000;
const LIVEKIT_TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const SOURCE_FINGERPRINT_PATTERN = /^[0-9a-f]{64}$/;

export type RoomLiveKitSessionOptions = {
  allowInsecureLocalhost?: boolean;
  expectedRoomName?: string;
  /**
   * Skip comparing the server-issued expiry to this device's clock. Browser
   * clients receive responses already checked by the same-origin server proxy;
   * a phone with a skewed clock must not reject a valid short-lived token.
   */
  skipLocalExpiryClockCheck?: boolean;
};

export type RoomPlaybackStreamSessionOptions = RoomLiveKitSessionOptions & {
  expectedRole?: RoomPlaybackStreamRole;
  expectedSourceFingerprint?: string;
  expectedStreamSessionId?: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isLoopbackHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return host === 'localhost' || host.endsWith('.localhost') || host === '::1' || /^127(?:\.\d{1,3}){3}$/.test(host);
}

function readLiveKitServerUrl(value: unknown, allowInsecureLocalhost: boolean): string | null {
  if (typeof value !== 'string' || value.length > 2_048) return null;
  try {
    const url = new URL(value);
    if (
      (url.protocol !== 'wss:' && url.protocol !== 'ws:') ||
      (url.protocol === 'ws:' && (!allowInsecureLocalhost || !isLoopbackHost(url.hostname))) ||
      !url.hostname || url.username || url.password || url.search || url.hash
    ) return null;
    return url.toString().replace(/\/$/, '');
  } catch {
    return null;
  }
}

export function readRoomLiveKitSession(value: unknown, options: RoomLiveKitSessionOptions = {}): RoomLiveKitSession | null {
  if (!isRecord(value)) return null;
  const serverUrl = readLiveKitServerUrl(value.serverUrl, options.allowInsecureLocalhost === true);
  const roomName = value.roomName;
  const token = value.token;
  const expiresAt = value.expiresAt;
  const expiry = typeof expiresAt === 'string' ? Date.parse(expiresAt) : Number.NaN;
  const now = Date.now();
  if (
    !serverUrl ||
    typeof roomName !== 'string' || roomName.length === 0 || roomName.length > ROOM_NAME_MAX_LENGTH ||
    roomName.trim() !== roomName || /[\u0000-\u001f\u007f]/u.test(roomName) ||
    (options.expectedRoomName !== undefined && roomName !== options.expectedRoomName) ||
    typeof token !== 'string' || token.length > TOKEN_MAX_LENGTH || !LIVEKIT_TOKEN_PATTERN.test(token) ||
    typeof expiresAt !== 'string' || expiresAt.length > 40 || !Number.isFinite(expiry) ||
    (options.skipLocalExpiryClockCheck !== true && (expiry <= now || expiry - now > MAX_ROOM_LIVEKIT_TOKEN_TTL_MS))
  ) return null;

  return { serverUrl, roomName, token, expiresAt };
}

export function readRoomPlaybackStreamTokenRequest(value: unknown): RoomPlaybackStreamTokenRequest | null {
  if (!isRecord(value)) return null;
  if (value.role !== 'publisher' && value.role !== 'subscriber') return null;
  if (typeof value.sourceFingerprint !== 'string' || !SOURCE_FINGERPRINT_PATTERN.test(value.sourceFingerprint)) return null;
  if (value.role === 'publisher') {
    return hasExactKeys(value, ['role', 'sourceFingerprint'])
      ? { role: value.role, sourceFingerprint: value.sourceFingerprint }
      : null;
  }
  if (!hasExactKeys(value, ['role', 'sourceFingerprint', 'streamSessionId']) || !isPlaybackStreamSessionId(value.streamSessionId)) {
    return null;
  }
  return { role: value.role, sourceFingerprint: value.sourceFingerprint, streamSessionId: value.streamSessionId };
}

export function readRoomPlaybackStreamStopRequest(value: unknown): RoomPlaybackStreamStopRequest | null {
  if (!isRecord(value) || !hasExactKeys(value, ['sourceFingerprint', 'streamSessionId'])) return null;
  if (typeof value.sourceFingerprint !== 'string' || !SOURCE_FINGERPRINT_PATTERN.test(value.sourceFingerprint)) return null;
  if (!isPlaybackStreamSessionId(value.streamSessionId)) return null;
  return { sourceFingerprint: value.sourceFingerprint, streamSessionId: value.streamSessionId };
}

export function readRoomPlaybackStreamSession(
  value: unknown,
  options: RoomPlaybackStreamSessionOptions = {},
): RoomPlaybackStreamSession | null {
  if (!isRecord(value) || !hasExactKeys(value, [
    'serverUrl', 'roomName', 'token', 'expiresAt', 'role', 'sourceFingerprint', 'streamSessionId',
  ])) {
    return null;
  }
  if (value.role !== 'publisher' && value.role !== 'subscriber') return null;
  if (typeof value.sourceFingerprint !== 'string' || !SOURCE_FINGERPRINT_PATTERN.test(value.sourceFingerprint)) return null;
  if (!isPlaybackStreamSessionId(value.streamSessionId)) return null;
  if (options.expectedRole !== undefined && value.role !== options.expectedRole) return null;
  if (options.expectedSourceFingerprint !== undefined && value.sourceFingerprint !== options.expectedSourceFingerprint) return null;
  if (options.expectedStreamSessionId !== undefined && value.streamSessionId !== options.expectedStreamSessionId) return null;
  const session = readRoomLiveKitSession(value, options);
  return session
    ? {
      ...session,
      role: value.role,
      sourceFingerprint: value.sourceFingerprint,
      streamSessionId: value.streamSessionId,
    }
    : null;
}

export function readRoomPlaybackStreamStopResponse(value: unknown): { stopped: true } | null {
  if (!isRecord(value) || !hasExactKeys(value, ['stopped']) || value.stopped !== true) return null;
  return { stopped: true };
}

function hasExactKeys(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}
