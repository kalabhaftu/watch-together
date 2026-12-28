import type { Socket } from 'socket.io-client';
import type { DirectRealtimeClientEvents, DirectRealtimeServerEvents } from '../../../../../packages/contracts/direct-realtime';
import type { RoomRealtimeClientEvents, RoomRealtimeServerEvents } from '../../../../../packages/contracts/room-realtime';

type RealtimeSocket = Socket<RoomRealtimeServerEvents & DirectRealtimeServerEvents, RoomRealtimeClientEvents & DirectRealtimeClientEvents>;

type StreamControls = {
  ready(): void;
  receive(name: string, data: unknown): void;
  unavailable(): void;
  revoked(): void;
};

type StreamOptions = {
  fallbackUrl: string;
  eventNames: readonly string[];
  configure(socket: RealtimeSocket, controls: StreamControls): void;
};

const SOCKET_START_TIMEOUT_MS = 5_000;

/** Owns the Socket.IO connection and authorized SSE fallback for one stream. */
export class SocketBackedEventStream extends EventTarget {
  readyState = 0;
  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  private socket: RealtimeSocket | null = null;
  private source: EventSource | null = null;
  private startTimer: number | null = null;
  private closed = false;
  private usingSse = false;

  constructor(private readonly options: StreamOptions) {
    super();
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
      const socket: RealtimeSocket = io({ path: '/socket.io', transports: ['websocket'], withCredentials: true,
        autoConnect: false, reconnection: false });
      this.socket = socket;
      this.options.configure(socket, {
        ready: () => {
          if (this.closed || this.socket !== socket) return;
          if (this.startTimer !== null) window.clearTimeout(this.startTimer);
          this.startTimer = null;
          this.readyState = 1;
          this.emit('open');
        },
        receive: (name, value) => {
          if (this.closed || this.socket !== socket || !this.options.eventNames.includes(name)) return;
          try {
            const data = JSON.stringify(value);
            if (typeof data === 'string' && data.length <= 1024 * 1024) this.emit(name, data);
          } catch { /* Ignore malformed transient data. */ }
        },
        unavailable: () => { if (this.socket === socket) this.startSse(); },
        revoked: () => {
          if (this.closed || this.socket !== socket) return;
          this.emit('access-revoked', JSON.stringify({ message: 'Access has ended.' }));
          this.close();
        },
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
      const source = new EventSource(this.options.fallbackUrl, { withCredentials: true });
      this.source = source;
      source.onopen = () => { this.readyState = 1; this.emit('open'); };
      source.onerror = () => { this.readyState = source.readyState; this.emit('error'); };
      for (const name of this.options.eventNames) {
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
