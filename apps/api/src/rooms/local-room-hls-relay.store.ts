import {
  obsoleteRoomHlsSegment, ROOM_HLS_IDLE_MS, ROOM_HLS_MAX_SESSION_BYTES, ROOM_HLS_MAX_SESSION_FILES,
  ROOM_HLS_MAX_SESSIONS, type RoomHlsRelayStore, type RoomHlsStoreCommand, type RoomHlsStoreResult,
} from './room-hls-relay-store.js';

type Session = {
  roomId: string; ownerId: string; touched: number; bytes: number; published: boolean; files: Map<string, Buffer>;
};

export class LocalRoomHlsRelayStore implements RoomHlsRelayStore {
  private readonly sessions = new Map<string, Session>();
  private readonly timer = setInterval(() => this.expire(), 15_000);

  constructor() { this.timer.unref(); }

  private expire(): void {
    const now = Date.now();
    for (const [id, session] of this.sessions) if (now - session.touched >= ROOM_HLS_IDLE_MS) this.sessions.delete(id);
  }

  async execute(command: RoomHlsStoreCommand): Promise<RoomHlsStoreResult> {
    const now = Date.now();
    this.expire();
    const { action, roomId, id, ownerId, name } = command;
    if (action === 'create') {
      for (const [key, session] of this.sessions) if (session.roomId === roomId) this.sessions.delete(key);
      if (this.sessions.size >= ROOM_HLS_MAX_SESSIONS) return { status: 'capacity' };
      this.sessions.set(id, { roomId, ownerId, touched: now, bytes: 0, published: false, files: new Map() });
      return { status: 'ok' };
    }
    const session = this.sessions.get(id);
    if (!session || session.roomId !== roomId || (action !== 'discard' && session.ownerId !== ownerId)) return { status: 'missing' };
    if (action === 'discard' || action === 'remove') {
      this.sessions.delete(id);
      return { status: 'ok' };
    }
    if (action === 'read') {
      const bytes = name ? session.files.get(name) : undefined;
      return bytes ? { status: 'ok', bytes } : { status: 'missing' };
    }
    if (action === 'prepare') {
      if (!session.files.has('master.m3u8')) return { status: 'not-ready' };
      session.published = true;
      session.touched = now;
      return { status: 'ok' };
    }
    if (session.published && !command.current) return { status: 'changed' };
    if (action === 'inspect') return { status: 'ok' };
    if (action !== 'put' || !name || !command.bytes) return { status: 'missing' };
    const obsolete = [...session.files.keys()].filter((candidate) => obsoleteRoomHlsSegment(name, candidate));
    const removedBytes = obsolete.reduce((sum, candidate) => sum + session.files.get(candidate)!.length, 0);
    const bytes = session.bytes - removedBytes - (session.files.get(name)?.length ?? 0) + command.bytes.length;
    const count = session.files.size - obsolete.length + (session.files.has(name) ? 0 : 1);
    if (bytes > ROOM_HLS_MAX_SESSION_BYTES) return { status: 'too-large' };
    if (count > ROOM_HLS_MAX_SESSION_FILES) return { status: 'file-limit' };
    for (const candidate of obsolete) session.files.delete(candidate);
    session.files.set(name, command.bytes);
    session.bytes = bytes;
    session.touched = now;
    return { status: 'ok' };
  }

  async close(): Promise<void> { clearInterval(this.timer); this.sessions.clear(); }
}
