export const ROOM_HLS_IDLE_MS = 45_000;
export const ROOM_HLS_MAX_SESSIONS = 4;
export const ROOM_HLS_MAX_SESSION_BYTES = 16 * 1024 * 1024;
export const ROOM_HLS_MAX_SESSION_FILES = 256;
export const ROOM_HLS_MAX_UPLOADS = 4;

export type RoomHlsStoreCommand = {
  action: 'create' | 'inspect' | 'put' | 'read' | 'remove' | 'prepare' | 'discard';
  roomId: string;
  id: string;
  ownerId: string;
  current?: boolean;
  name?: string;
  bytes?: Buffer;
};

export type RoomHlsStoreResult = {
  status: 'ok' | 'missing' | 'changed' | 'not-ready' | 'capacity' | 'too-large' | 'file-limit';
  bytes?: Buffer;
};

export interface RoomHlsRelayStore {
  execute(command: RoomHlsStoreCommand): Promise<RoomHlsStoreResult>;
  close(): Promise<void>;
}

/** Names are validated at the HTTP boundary before reaching either store. */
export function obsoleteRoomHlsSegment(name: string, candidate: string): boolean {
  const next = /^segment-(\d+)-(\d+)\.m4s$/.exec(name);
  const old = /^segment-(\d+)-(\d+)\.m4s$/.exec(candidate);
  return !!next && !!old && next[1] === old[1] && Number(old[2]) < Number(next[2]) - 8;
}
