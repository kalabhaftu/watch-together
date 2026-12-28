import type { Socket } from 'socket.io-client';
import { readRoomRealtimeEvent, roomRealtimeEvents, type RoomRealtimeServerEvents, type RoomRealtimeClientEvents } from '../../../../../packages/contracts/room-realtime';

const ROOM_EVENTS = [...roomRealtimeEvents, 'access-revoked'] as const;
const SOCKET_START_TIMEOUT_MS = 5_000;

/** Socket.IO for room updates, with the existing authorized SSE endpoint as recovery. */
export class RoomEventStream extends EventTarget {
  readyState = 0;
  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  private socket: Socket<RoomRealtimeServerEvents, RoomRealtimeClientEvents> | null = null;
  private source: EventSource | null = null;
  private startTimer: number | null = null;
  private closed = false;
  private usingSse = false;

  constructor(private readonly roomId: string) {
    super();
    // Let callers attach listeners before either transport can deliver events.
    queueMicrotask(() => { void this.startSocket(); });
  }

  private emit(type: string, data?: string): void {
    const event = data === undefined ? new Event(type) : new MessageEvent(type, { data });
    this.dispatchEvent(event);
    if (type === 'open') this.onopen?.(event);
    if (type === 'error') this.onerror?.(event);
  }

  private clearSocket(): void {
    if (this.startTimer !== null) window.clearTimeout(this.startTimer);
    this.startTimer = null;
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }

  private async startSocket(): Promise<void> {
    if (this.closed) return;
    if (typeof WebSocket === 'undefined' || process.env.NEXT_PUBLIC_SOCKET_IO_ENABLED === 'false') {
      this.startSse();
      return;
    }
    this.startTimer = window.setTimeout(() => this.startSse(), SOCKET_START_TIMEOUT_MS);
    try {
      const { io } = await import('socket.io-client');
      if (this.closed || this.usingSse) return;
      const socket: Socket<RoomRealtimeServerEvents, RoomRealtimeClientEvents> = io({
        path: '/socket.io', transports: ['websocket'], withCredentials: true,
        autoConnect: false, reconnection: false,
      });
      this.socket = socket;
      socket.on('room:event', (value) => {
        const event = readRoomRealtimeEvent(value, this.roomId);
        if (this.closed || !event) return;
        try {
          const data = JSON.stringify(event.data);
          if (typeof data === 'string' && data.length <= 1024 * 1024) this.emit(event.event, data);
        } catch {
          // Ignore invalid transient payloads. HTTP refresh and SSE remain available.
        }
      });
      socket.on('room:closed', (value: { roomId?: string; reason?: string }) => {
        if (this.closed || value?.roomId !== this.roomId) return;
        if (value.reason === 'revoked') {
          this.emit('access-revoked', JSON.stringify({ message: 'Room access has ended.' }));
          this.close();
        } else this.startSse();
      });
      socket.on('connect', () => {
        socket.emit('room:subscribe', { roomId: this.roomId }, (result: { ok?: boolean }) => {
          if (this.closed || this.socket !== socket) return;
          if (!result?.ok) { this.startSse(); return; }
          if (this.startTimer !== null) window.clearTimeout(this.startTimer);
          this.startTimer = null;
          this.readyState = 1;
          this.emit('open');
        });
      });
      socket.on('connect_error', () => this.startSse());
      socket.on('disconnect', () => this.startSse());
      socket.connect();
    } catch {
      this.startSse();
    }
  }

  private startSse(): void {
    if (this.closed || this.usingSse) return;
    this.usingSse = true;
    const wasOpen = this.readyState === 1;
    this.clearSocket();
    this.readyState = 0;
    if (wasOpen) this.emit('error');
    if (typeof EventSource === 'undefined') {
      this.readyState = 2;
      this.emit('error');
      return;
    }
    try {
      const source = new EventSource(`/api/rooms/${encodeURIComponent(this.roomId)}/playback/events`, { withCredentials: true });
      this.source = source;
      source.onopen = () => { this.readyState = 1; this.emit('open'); };
      source.onerror = () => { this.readyState = source.readyState; this.emit('error'); };
      for (const name of ROOM_EVENTS) {
        source.addEventListener(name, (event) => {
          if (event instanceof MessageEvent && typeof event.data === 'string') this.emit(name, event.data);
        });
      }
    } catch {
      this.readyState = 2;
      this.emit('error');
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.readyState = 2;
    this.clearSocket();
    this.source?.close();
    this.source = null;
  }
}
