export type RoomLiveKitSession = {
  serverUrl: string;
  roomName: string;
  token: string;
  expiresAt: string;
};

const ROOM_NAME_MAX_LENGTH = 128;
const TOKEN_MAX_LENGTH = 8_192;
const MAX_ROOM_LIVEKIT_TOKEN_TTL_MS = 10 * 60_000;
const LIVEKIT_TOKEN_PATTERN = /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;

export type RoomLiveKitSessionOptions = {
  allowInsecureLocalhost?: boolean;
  expectedRoomName?: string;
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
    expiry <= now || expiry - now > MAX_ROOM_LIVEKIT_TOKEN_TTL_MS
  ) return null;

  return { serverUrl, roomName, token, expiresAt };
}
