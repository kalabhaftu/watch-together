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
const SOCKET_RETRY_INITIAL_MS = 1_000;
const SOCKET_RETRY_MAX_MS = 30_000;
const SOCKET_STABLE_MS = 30_000;

/** Owns the Socket.IO connection and authorized SSE fallback for one stream. */
export class SocketBackedEventStream extends EventTarget {
  readyState = 0;
  onopen: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  private socket: RealtimeSocket | null = null;
  private source: EventSource | null = null;
  private startTimer: number | null = null;
  private retryTimer: number | null = null;
  private stableTimer: number | null = null;
  private socketAttempt = 0;
  private retryCount = 0;
  private closed = false;
  private usingSse = false;

  constructor(private readonly options: StreamOptions) {
    super();
    window.addEventListener('online', this.onConnectionChange);
    window.addEventListener('offline', this.onConnectionChange);
    document.addEventListener('visibilitychange', this.onConnectionChange);
    queueMicrotask(() => { void this.startSocket(); });
  }

  private emit(type: string, data?: string): void {
    const event = data === undefined ? new Event(type) : new MessageEvent(type, { data });
    this.dispatchEvent(event);
    if (type === 'open') this.onopen?.(event);
    if (type === 'error') this.onerror?.(event);
  }

  private clearSocket(): void {
    this.socketAttempt++;
    if (this.startTimer !== null) window.clearTimeout(this.startTimer);
    this.startTimer = null;
    if (this.stableTimer !== null) window.clearTimeout(this.stableTimer);
    this.stableTimer = null;
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
  }

  private clearRetry(): void {
    if (this.retryTimer !== null) window.clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }

  private canRetry(): boolean {
    return !this.closed && typeof WebSocket !== 'undefined' &&
      process.env.NEXT_PUBLIC_SOCKET_IO_ENABLED !== 'false' &&
      navigator.onLine && document.visibilityState === 'visible';
  }

  private readonly onConnectionChange = (): void => {
    if (!this.canRetry()) {
      this.clearRetry();
      // Keep the authorized SSE stream alive. Cancel an unfinished upgrade.
      if (this.usingSse) this.clearSocket();
      return;
    }
    if (this.usingSse) this.scheduleRetry();
  };

  private scheduleRetry(): void {
    if (!this.usingSse || !this.canRetry() || this.retryTimer !== null || this.startTimer !== null) return;
    const base = Math.min(SOCKET_RETRY_MAX_MS, SOCKET_RETRY_INITIAL_MS * 2 ** Math.min(this.retryCount++, 5));
    const delay = Math.min(SOCKET_RETRY_MAX_MS, base * (0.75 + Math.random() * 0.5));
    this.retryTimer = window.setTimeout(() => {
      this.retryTimer = null;
      if (this.canRetry()) void this.startSocket();
    }, delay);
  }

  private socketFailed(attempt: number): void {
    if (this.closed || this.socketAttempt !== attempt) return;
    if (this.usingSse) {
      this.clearSocket();
      this.scheduleRetry();
    } else {
      this.startSse();
    }
  }

  private async startSocket(): Promise<void> {
    if (this.closed || this.startTimer !== null || this.socket) return;
    if (typeof WebSocket === 'undefined' || process.env.NEXT_PUBLIC_SOCKET_IO_ENABLED === 'false') {
      this.startSse();
      return;
    }
    const attempt = ++this.socketAttempt;
    this.startTimer = window.setTimeout(() => this.socketFailed(attempt), SOCKET_START_TIMEOUT_MS);
    try {
      const { io } = await import('socket.io-client');
      if (this.closed || this.socketAttempt !== attempt) return;
      const socket: RealtimeSocket = io({ path: '/socket.io', transports: ['websocket'], withCredentials: true,
        autoConnect: false, reconnection: false });
      this.socket = socket;
      this.options.configure(socket, {
        ready: () => {
          if (this.closed || this.socket !== socket) return;
          if (this.startTimer !== null) window.clearTimeout(this.startTimer);
          this.startTimer = null;
          // Switch only after the server has authorized the socket subscription.
          this.source?.close();
          this.source = null;
          this.usingSse = false;
          this.clearRetry();
          this.stableTimer = window.setTimeout(() => { this.retryCount = 0; }, SOCKET_STABLE_MS);
          this.readyState = 1;
          this.emit('open');
        },
        receive: (name, value) => {
          if (this.closed || this.usingSse || this.readyState !== 1 ||
              this.socket !== socket || !this.options.eventNames.includes(name)) return;
          try {
            const data = JSON.stringify(value);
            if (typeof data === 'string' && data.length <= 1024 * 1024) this.emit(name, data);
          } catch { /* Ignore malformed transient data. */ }
        },
        unavailable: () => this.socketFailed(attempt),
        revoked: () => {
          if (this.closed || this.socket !== socket) return;
          this.emit('access-revoked', JSON.stringify({ message: 'Access has ended.' }));
          this.close();
        },
      });
      socket.on('connect_error', () => this.socketFailed(attempt));
      socket.on('disconnect', () => this.socketFailed(attempt));
      socket.connect();
    } catch {
      this.socketFailed(attempt);
    }
  }

  private startSse(): void {
    if (this.closed || this.usingSse) return;
    this.usingSse = true;
    const wasOpen = this.readyState === 1;
    this.clearSocket();
    this.readyState = 0;
    this.scheduleRetry();
    if (wasOpen) this.emit('error');
    if (this.closed) return;
    if (typeof EventSource === 'undefined') {
      this.readyState = 2;
      this.emit('error');
      return;
    }
    try {
      const source = new EventSource(this.options.fallbackUrl, { withCredentials: true });
      this.source = source;
      source.onopen = () => {
        if (this.closed || this.source !== source) return;
        this.readyState = 1;
        this.emit('open');
      };
      source.onerror = () => {
        if (this.closed || this.source !== source) return;
        this.readyState = source.readyState;
        this.emit('error');
      };
      for (const name of this.options.eventNames) {
        source.addEventListener(name, (event) => {
          if (!this.closed && this.source === source && event instanceof MessageEvent &&
              typeof event.data === 'string') this.emit(name, event.data);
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
    this.clearRetry();
    window.removeEventListener('online', this.onConnectionChange);
    window.removeEventListener('offline', this.onConnectionChange);
    document.removeEventListener('visibilitychange', this.onConnectionChange);
    this.clearSocket();
    this.source?.close();
    this.source = null;
  }
}
