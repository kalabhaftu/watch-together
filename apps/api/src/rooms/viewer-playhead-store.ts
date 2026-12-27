import { MAX_ROOM_VIEWER_PLAYHEADS, ROOM_VIEWER_PLAYHEAD_TTL_MS } from '../../../../packages/contracts/room-viewer-playheads.js';

export type ViewerReport = { userId: string; positionMs: number; observedAt: number };
export interface ViewerPlayheadStore {
  read(roomId: string, revision: number): Promise<ViewerReport[]>;
  write(roomId: string, revision: number, userId: string, positionMs: number): Promise<ViewerReport[] | null>;
  clear(roomId: string, revision: number, userId: string): Promise<void>;
  close(): Promise<void>;
}

type RoomReports = { revision: number; viewers: Map<string, ViewerReport> };

export class LocalViewerPlayheadStore implements ViewerPlayheadStore {
  private readonly rooms = new Map<string, RoomReports>();

  private current(roomId: string, revision: number): RoomReports | undefined {
    const room = this.rooms.get(roomId);
    if (!room || room.revision > revision) return undefined;
    if (room.revision < revision) { this.rooms.delete(roomId); return undefined; }
    const cutoff = Date.now() - ROOM_VIEWER_PLAYHEAD_TTL_MS;
    for (const [id, report] of room.viewers) if (report.observedAt <= cutoff) room.viewers.delete(id);
    if (!room.viewers.size) { this.rooms.delete(roomId); return undefined; }
    return room;
  }

  async read(roomId: string, revision: number) { return [...(this.current(roomId, revision)?.viewers.values() ?? [])]; }

  async write(roomId: string, revision: number, userId: string, positionMs: number) {
    if ((this.rooms.get(roomId)?.revision ?? revision) > revision) return null;
    const room = this.current(roomId, revision) ?? { revision, viewers: new Map<string, ViewerReport>() };
    if (!room.viewers.has(userId) && room.viewers.size >= MAX_ROOM_VIEWER_PLAYHEADS) {
      const oldest = [...room.viewers.values()].sort((a, b) => a.observedAt - b.observedAt)[0];
      if (oldest) room.viewers.delete(oldest.userId);
    }
    room.viewers.set(userId, { userId, positionMs, observedAt: Date.now() });
    this.rooms.delete(roomId);
    if (this.rooms.size >= 200) this.rooms.delete(this.rooms.keys().next().value!);
    this.rooms.set(roomId, room);
    return [...room.viewers.values()];
  }

  async clear(roomId: string, revision: number, userId: string) {
    const room = this.current(roomId, revision);
    room?.viewers.delete(userId);
    if (room && !room.viewers.size) this.rooms.delete(roomId);
  }

  async close() { this.rooms.clear(); }
}
