import { HttpException } from '@nestjs/common';
import type { RoomRealtimeCloseReason as RoomSocketCloseReason, RoomRealtimeEvent as RoomSocketEvent } from '../../../../packages/contracts/room-realtime.js';
import { PlaybackService } from '../rooms/playback.service.js';
import { RoomEventHub, type RoomStreamEvent } from '../rooms/room-event-hub.js';

export function roomSocketFailure(error: unknown): RoomSocketCloseReason {
  return error instanceof HttpException && [401, 403, 404].includes(error.getStatus())
    ? 'revoked' : 'unavailable';
}

/** Owns one hub listener, including the initial state read and its buffered events. */
export class RoomSocketSubscription {
  private release?: () => void;
  private closed = false;
  private bootstrapping = true;
  private readonly pending = new Map<string, RoomStreamEvent>();

  constructor(
    private readonly roomId: string,
    private readonly userId: string,
    private readonly playback: PlaybackService,
    private readonly hub: RoomEventHub,
    private readonly verifySession: () => Promise<void>,
    private readonly emit: (event: RoomSocketEvent) => void,
    private readonly onClose: (reason: RoomSocketCloseReason) => void,
  ) {}

  async start(): Promise<boolean> {
    try {
      await this.verifySession();
      if (this.closed) return false;
      const release = this.hub.subscribe(this.roomId, this.userId,
        (event) => this.receive(event), (reason) => this.close(reason));
      if (!release) {
        this.close('unavailable');
        return false;
      }
      this.release = release;
      const initial = await this.playback.streamState(this.roomId, this.userId);
      await this.verifySession();
      if (this.closed) return false;
      this.emit({ roomId: this.roomId, event: 'snapshot', data: {
        playback: initial.playback, serverTime: initial.serverTime,
      } });
      this.emit({ roomId: this.roomId, event: 'queue', data: {
        items: initial.items, revision: initial.revision, currentQueueItemId: initial.currentQueueItemId,
      } });
      this.bootstrapping = false;
      const buffered = [...this.pending.values()].sort((a, b) => a.sequence - b.sequence);
      this.pending.clear();
      for (const event of buffered) {
        if (event.event === 'snapshot' && event.revision <= (initial.playback?.revision ?? 0)) continue;
        if (event.event === 'queue' && event.revision <= initial.revision) continue;
        this.send(event);
      }
      return !this.closed;
    } catch (error) {
      this.close(roomSocketFailure(error));
      return false;
    }
  }

  async revalidate(): Promise<void> {
    if (this.closed) return;
    try {
      await this.playback.revalidateMembership(this.roomId, this.userId);
    } catch (error) {
      this.close(roomSocketFailure(error));
    }
  }

  heartbeat(): void {
    if (!this.closed && !this.bootstrapping) {
      this.emit({ roomId: this.roomId, event: 'heartbeat', data: { serverTime: new Date().toISOString() } });
    }
  }

  close(reason?: RoomSocketCloseReason): void {
    if (this.closed) return;
    this.closed = true;
    this.release?.();
    this.release = undefined;
    this.pending.clear();
    if (reason) this.onClose(reason);
  }

  private receive(event: RoomStreamEvent): void {
    if (this.closed || (event.event === 'typing' && event.excludedUserIds.has(this.userId))) return;
    if (!this.bootstrapping) {
      this.send(event);
      return;
    }
    const key = event.event === 'typing' ? 'typing:' + event.data.userId : event.event;
    const previous = this.pending.get(key);
    if (!previous && this.pending.size >= 128) {
      this.close('unavailable');
      return;
    }
    if (!previous || event.revision > previous.revision) this.pending.set(key, event);
  }

  private send(event: RoomStreamEvent): void {
    // Do not serialize hub-only fields such as typing exclusion lists.
    this.emit({ roomId: this.roomId, event: event.event, data: event.data, sequence: event.sequence });
  }
}
