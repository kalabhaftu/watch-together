export type RoomSummary = {
  id: string;
  name: string;
  ownerId: string;
  createdAt: string;
  memberCount: number;
  role: string;
};

export type RoomMember = {
  userId: string;
  username: string;
  displayName: string;
  role: string;
  joinedAt: string;
};

export type RoomDetails = { room: RoomSummary; members: RoomMember[] };

export type RoomPresenceMember = {
  id: string;
  username: string;
  displayName: string;
  statusText: string | null;
  presence: { status: 'online' | 'offline'; lastSeenAt: string | null };
};

export type RoomInvite = {
  id: string;
  expiresAt: string;
  maxUses: number | null;
  uses: number;
  inviteUrl: string;
};

export type PlaybackSnapshot = {
  roomId: string;
  revision: number;
  sourceUrl: string | null;
  title: string | null;
  positionMs: number;
  isPlaying: boolean;
  playbackRate: number;
  loop: boolean;
  currentQueueItemId: string | null;
  updatedAt: string;
};

export type PlaybackResponse = { playback: PlaybackSnapshot | null; serverTime: string };

export type QueueItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  position: number;
  addedAt: string;
  addedByUserId: string;
};

export type RoomQueue = {
  items: QueueItem[];
  revision: number;
  currentQueueItemId: string | null;
};

export class RoomRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'RoomRequestError';
    this.status = status;
  }
}

export async function roomRequest(
  path: string,
  method: 'GET' | 'POST' | 'DELETE',
  body?: Record<string, string | number | boolean>,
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
    const message =
      typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
        ? payload.message
        : 'The request could not be completed.';
    throw new RoomRequestError(message, response.status);
  }
  return payload;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isString(value: unknown, maxLength: number): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= maxLength;
}

function isTitle(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 &&
    Array.from(value).length <= 120 && new TextEncoder().encode(value).byteLength <= 480;
}

function isDateString(value: unknown): value is string {
  return isString(value, 40) && Number.isFinite(Date.parse(value));
}

export function readRoomSummary(value: unknown): RoomSummary | null {
  if (!isRecord(value)) return null;
  const id = value.id;
  const name = value.name;
  const ownerId = value.ownerId;
  const createdAt = value.createdAt;
  const memberCount = value.memberCount;
  const role = value.role;
  if (
    !isString(id, 36) ||
    !UUID_PATTERN.test(id) ||
    !isString(name, 80) ||
    !isString(ownerId, 36) ||
    !UUID_PATTERN.test(ownerId) ||
    !isDateString(createdAt) ||
    typeof memberCount !== 'number' || !Number.isSafeInteger(memberCount) || memberCount < 1 ||
    !isString(role, 32)
  ) {
    return null;
  }
  return {
    id,
    name,
    ownerId,
    createdAt,
    memberCount,
    role,
  };
}

export function readRoomList(value: unknown): RoomSummary[] | null {
  if (!isRecord(value) || !Array.isArray(value.rooms) || value.rooms.length > 500) return null;
  const rooms = value.rooms.map(readRoomSummary);
  return rooms.every((room): room is RoomSummary => room !== null) ? rooms : null;
}

export function readRoomDetails(value: unknown): RoomDetails | null {
  if (!isRecord(value) || !Array.isArray(value.members) || value.members.length > 500) return null;
  const room = readRoomSummary(value.room);
  if (!room) return null;
  const members: RoomMember[] = [];
  for (const entry of value.members) {
    if (!isRecord(entry)) return null;
    const userId = entry.userId;
    const username = entry.username;
    const displayName = entry.displayName;
    const role = entry.role;
    const joinedAt = entry.joinedAt;
    if (
      !isString(userId, 36) ||
      !UUID_PATTERN.test(userId) ||
      !isString(username, 24) ||
      !isString(displayName, 50) ||
      !isString(role, 32) ||
      !isDateString(joinedAt)
    ) {
      return null;
    }
    members.push({
      userId,
      username,
      displayName,
      role,
      joinedAt,
    });
  }
  return { room, members };
}

export function readRoomPresence(value: unknown): RoomPresenceMember[] | null {
  if (!isRecord(value) || !Array.isArray(value.members) || value.members.length > 50) return null;
  const members = value.members.map((entry): RoomPresenceMember | null => {
    if (!isRecord(entry) || !isRecord(entry.presence)) return null;
    const id = entry.id;
    const username = entry.username;
    const displayName = entry.displayName;
    const statusText = entry.statusText;
    const status = entry.presence.status;
    const lastSeenAt = entry.presence.lastSeenAt;
    if (
      !isString(id, 36) || !UUID_PATTERN.test(id) ||
      !isString(username, 24) || !/^[a-z0-9_]{3,24}$/.test(username) ||
      !isString(displayName, 50) ||
      (statusText !== null && (
        typeof statusText !== 'string' || statusText.length === 0 || statusText !== statusText.trim() ||
        Array.from(statusText).length > 80 || /[\u0000-\u001f\u007f]/u.test(statusText)
      )) ||
      (status !== 'online' && status !== 'offline') ||
      (lastSeenAt !== null && !isDateString(lastSeenAt))
    ) return null;
    return { id, username, displayName, statusText: statusText as string | null, presence: { status, lastSeenAt } };
  });
  return members.every((member): member is RoomPresenceMember => member !== null) ? members : null;
}

export function readRoomFromResponse(value: unknown): RoomSummary | null {
  if (!isRecord(value)) return null;
  return readRoomSummary(value.room);
}

export function readInviteFromResponse(value: unknown): RoomInvite | null {
  if (!isRecord(value) || !isRecord(value.invite)) return null;
  const invite = value.invite;
  const id = invite.id;
  const expiresAt = invite.expiresAt;
  const maxUses = invite.maxUses;
  const uses = invite.uses;
  const inviteUrl = invite.inviteUrl;
  if (
    !isString(id, 36) ||
    !UUID_PATTERN.test(id) ||
    !isDateString(expiresAt) ||
    (maxUses !== null && (typeof maxUses !== 'number' || !Number.isSafeInteger(maxUses) || maxUses < 1)) ||
    typeof uses !== 'number' || !Number.isSafeInteger(uses) || uses < 0 ||
    !isString(inviteUrl, 2_048)
  ) {
    return null;
  }
  return {
    id,
    expiresAt,
    maxUses,
    uses,
    inviteUrl,
  };
}

function isAllowedMediaUrl(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 2_048) return false;
  try {
    const url = new URL(value);
    if (url.username || url.password) return false;
    if (url.protocol === 'https:' && url.hostname) return true;
    const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
    return process.env.NODE_ENV === 'development' && url.protocol === 'http:' && localHosts.has(url.hostname);
  } catch {
    return false;
  }
}

export function readPlaybackResponse(value: unknown, expectedRoomId: string): PlaybackResponse | null {
  if (!isRecord(value) || !isDateString(value.serverTime)) return null;
  if (value.playback === null) return { playback: null, serverTime: value.serverTime };
  if (!isRecord(value.playback)) return null;
  const snapshot = value.playback;
  const roomId = snapshot.roomId;
  const revision = snapshot.revision;
  const sourceUrl = snapshot.sourceUrl;
  const title = snapshot.title;
  const positionMs = snapshot.positionMs;
  const isPlaying = snapshot.isPlaying;
  const playbackRate = snapshot.playbackRate;
  const loop = snapshot.loop;
  const currentQueueItemId = snapshot.currentQueueItemId;
  const updatedAt = snapshot.updatedAt;
  if (
    typeof roomId !== 'string' || !UUID_PATTERN.test(roomId) || roomId !== expectedRoomId ||
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (sourceUrl !== null && !isAllowedMediaUrl(sourceUrl)) ||
    (title !== null && !isTitle(title)) ||
    typeof positionMs !== 'number' || !Number.isSafeInteger(positionMs) || positionMs < 0 || positionMs > 7 * 24 * 60 * 60 * 1_000 ||
    typeof isPlaying !== 'boolean' ||
    typeof playbackRate !== 'number' || !Number.isFinite(playbackRate) || playbackRate < 0.25 || playbackRate > 2 ||
    typeof loop !== 'boolean' ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !UUID_PATTERN.test(currentQueueItemId))) ||
    !isDateString(updatedAt)
  ) {
    return null;
  }
  return {
    playback: { roomId, revision, sourceUrl, title, positionMs, isPlaying, playbackRate, loop, currentQueueItemId, updatedAt },
    serverTime: value.serverTime,
  };
}

function readQueueItem(value: unknown, expectedRoomId: string): QueueItem | null {
  if (!isRecord(value)) return null;
  const id = value.id;
  const roomId = value.roomId;
  const sourceUrl = value.sourceUrl;
  const title = value.title;
  const position = value.position;
  const addedAt = value.addedAt;
  const addedByUserId = value.addedByUserId;
  if (
    typeof id !== 'string' || !UUID_PATTERN.test(id) ||
    typeof roomId !== 'string' || roomId !== expectedRoomId || !UUID_PATTERN.test(roomId) ||
    !isAllowedMediaUrl(sourceUrl) || !isTitle(title) ||
    typeof position !== 'number' || !Number.isSafeInteger(position) || position < 0 ||
    !isDateString(addedAt) ||
    typeof addedByUserId !== 'string' || !UUID_PATTERN.test(addedByUserId)
  ) {
    return null;
  }
  return { id, roomId, sourceUrl, title, position, addedAt, addedByUserId };
}

export function readRoomQueue(value: unknown, expectedRoomId: string): RoomQueue | null {
  if (!isRecord(value) || !Array.isArray(value.items) || value.items.length > 100) return null;
  const revision = value.revision;
  const currentQueueItemId = value.currentQueueItemId;
  if (
    typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0 ||
    (currentQueueItemId !== null && (typeof currentQueueItemId !== 'string' || !UUID_PATTERN.test(currentQueueItemId)))
  ) {
    return null;
  }
  const items = value.items.map((item) => readQueueItem(item, expectedRoomId));
  return items.every((item): item is QueueItem => item !== null)
    ? { items, revision, currentQueueItemId }
    : null;
}

export function readQueueItemResponse(value: unknown, expectedRoomId: string): { item: QueueItem; revision: number } | null {
  if (!isRecord(value)) return null;
  const item = readQueueItem(value.item, expectedRoomId);
  const revision = value.revision;
  if (!item || typeof revision !== 'number' || !Number.isSafeInteger(revision) || revision < 0) return null;
  return { item, revision };
}
