import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { DirectRealtimeClientEvents, DirectRealtimeServerEvents } from '../../../../packages/contracts/direct-realtime.js';
import type { RoomRealtimeClientEvents, RoomRealtimeServerEvents } from '../../../../packages/contracts/room-realtime.js';
import { AuthService } from '../auth/auth.service.js';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { assertAllowedBrowserOrigin, sessionFromCookieHeader } from '../auth/session-http.js';
import { PlaybackService } from '../rooms/playback.service.js';
import { RoomEventHub } from '../rooms/room-event-hub.js';
import { normalizeRoomId } from '../rooms/playback-validation.js';
import { DirectMessageConversationAccessService } from '../social/direct-message-conversation-access.service.js';
import { DirectMessageEventsHub } from '../social/direct-message-events-hub.js';
import { DirectSocketSubscriptions } from './direct-socket-subscriptions.js';
import { RoomSocketSubscription } from './room-socket-subscription.js';
import { socketFailure } from './socket-failure.js';

type SocketIdentity = { userId: string; token: string };
type ClientEvents = RoomRealtimeClientEvents & DirectRealtimeClientEvents;
type ServerEvents = RoomRealtimeServerEvents & DirectRealtimeServerEvents;
type RealtimeSocket = Socket<ClientEvents, ServerEvents, Record<string, never>, SocketIdentity>;
type Services = {
  auth: AuthService; limiter: AuthRateLimiter; playback: PlaybackService; hub: RoomEventHub;
  directHub: DirectMessageEventsHub; directAccess: DirectMessageConversationAccessService;
};

const MAX_CONNECTIONS = 500;
const MAX_CONNECTIONS_PER_USER = 5;
const MAX_ROOMS_PER_CONNECTION = 2;
const HEARTBEAT_MS = 25_000;
const REVALIDATE_MS = 30_000;

function roomIdFrom(input: unknown): string | null {
  if (!input || typeof input !== 'object' || Array.isArray(input) ||
      !('roomId' in input) || typeof input.roomId !== 'string') return null;
  try { return normalizeRoomId(input.roomId); } catch { return null; }
}

/** Per-connection state, with no session credentials sent to the client. */
class RealtimeSocketConnection {
  private readonly rooms = new Map<string, RoomSocketSubscription>();
  private readonly direct: DirectSocketSubscriptions;
  private readonly heartbeat: NodeJS.Timeout;
  private readonly revalidation: NodeJS.Timeout;
  private checking = false;
  private windowStart = Date.now();
  private operations = 0;

  constructor(private readonly socket: RealtimeSocket, private readonly services: Services) {
    this.direct = new DirectSocketSubscriptions(
      socket.data.userId, services.directHub, services.directAccess, () => this.verifySession(),
      (event) => { if (socket.connected) socket.emit('direct:event', event); },
      (event) => { if (socket.connected) socket.emit('direct:closed', event); },
    );
    socket.on('direct:subscribe', (input, ack) => {
      if (typeof ack !== 'function') return;
      if (!this.allowOperation()) { ack({ ok: false }); return; }
      void this.direct.subscribe(input).then((ok) => ack({ ok: ok && socket.connected }));
    });
    socket.on('direct:unsubscribe', (input) => {
      if (this.allowOperation()) this.direct.unsubscribe(input);
    });
    socket.on('room:subscribe', (input, ack) => {
      if (typeof ack !== 'function') return;
      const roomId = roomIdFrom(input);
      if (!this.allowOperation() || !roomId || this.rooms.has(roomId) || this.rooms.size >= MAX_ROOMS_PER_CONNECTION) {
        ack({ ok: false });
        return;
      }
      const subscription = new RoomSocketSubscription(
        roomId, socket.data.userId, services.playback, services.hub,
        () => this.verifySession(),
        (event) => { if (socket.connected) socket.emit('room:event', event); },
        (reason) => {
          this.rooms.delete(roomId);
          if (socket.connected) socket.emit('room:closed', { roomId, reason });
        },
      );
      this.rooms.set(roomId, subscription);
      void subscription.start().then((ok) => ack({ ok: ok && socket.connected }));
    });
    socket.on('room:unsubscribe', (input) => {
      if (!this.allowOperation()) return;
      const roomId = roomIdFrom(input);
      if (!roomId) return;
      this.rooms.get(roomId)?.close();
      this.rooms.delete(roomId);
    });
    this.heartbeat = setInterval(() => {
      for (const room of this.rooms.values()) room.heartbeat();
    }, HEARTBEAT_MS);
    this.revalidation = setInterval(() => { void this.revalidate(); }, REVALIDATE_MS);
    this.heartbeat.unref();
    this.revalidation.unref();
    socket.on('disconnect', () => this.dispose());
  }

  private allowOperation(): boolean {
    const now = Date.now();
    if (now - this.windowStart >= 60_000) {
      this.windowStart = now;
      this.operations = 0;
    }
    return ++this.operations <= 60;
  }

  private async verifySession(): Promise<void> {
    const user = await this.services.auth.currentUser(this.socket.data.token);
    if (user.id !== this.socket.data.userId) throw new Error('Session changed.');
  }

  private async revalidate(): Promise<void> {
    if (this.checking || !this.socket.connected) return;
    this.checking = true;
    try {
      await this.verifySession();
      await Promise.all([...this.rooms.values()].map((room) => room.revalidate()));
      await this.direct.revalidate();
    } catch (error) {
      const reason = socketFailure(error);
      for (const room of [...this.rooms.values()]) room.close(reason);
      this.direct.close(reason);
      this.socket.disconnect(true);
    } finally {
      this.checking = false;
    }
  }

  private dispose(): void {
    clearInterval(this.heartbeat);
    clearInterval(this.revalidation);
    for (const room of this.rooms.values()) room.close();
    this.rooms.clear();
    this.direct.close();
  }
}

export function attachRealtimeSocketServer(httpServer: HttpServer, services: Services): () => void {
  const io = new Server<ClientEvents, ServerEvents, Record<string, never>, SocketIdentity>(httpServer, {
    path: '/socket.io', transports: ['websocket'], serveClient: false,
    maxHttpBufferSize: 1_024, connectTimeout: 10_000,
    allowRequest: (request, done) => {
      // Limit the Engine.IO transport before upgrade, including clients that never send a namespace CONNECT.
      try {
        if (!request.headers.origin) return done('Connection unavailable.', false);
        assertAllowedBrowserOrigin(request);
        const token = sessionFromCookieHeader(request.headers.cookie, services.auth.getSessionCookieName());
        if (!token || io.engine.clientsCount >= MAX_CONNECTIONS) return done('Connection unavailable.', false);
        void services.limiter.consumeShared('realtime-socket-handshake', request.socket.remoteAddress ?? 'unknown', 600, 60_000)
          .then(() => done(null, io.engine.clientsCount < MAX_CONNECTIONS), () => done('Connection unavailable.', false));
      } catch { done('Connection unavailable.', false); }
    },
  });
  const counts = new Map<string, number>();
  let total = 0;
  io.use((socket, next) => {
    void (async () => {
      if (total >= MAX_CONNECTIONS) throw new Error('Connection limit.');
      const token = sessionFromCookieHeader(socket.request.headers.cookie, services.auth.getSessionCookieName());
      const user = await services.auth.currentUser(token);
      if (!token || total >= MAX_CONNECTIONS || (counts.get(user.id) ?? 0) >= MAX_CONNECTIONS_PER_USER) {
        throw new Error('Connection unavailable.');
      }
      socket.data = { userId: user.id, token };
    })().then(() => next(), () => next(new Error('Connection unavailable.')));
  });
  io.on('connection', (socket) => {
    const userId = socket.data.userId;
    if (total >= MAX_CONNECTIONS || (counts.get(userId) ?? 0) >= MAX_CONNECTIONS_PER_USER) {
      socket.disconnect(true);
      return;
    }
    total++;
    counts.set(userId, (counts.get(userId) ?? 0) + 1);
    socket.once('disconnect', () => {
      total--;
      const remaining = (counts.get(userId) ?? 1) - 1;
      if (remaining) counts.set(userId, remaining);
      else counts.delete(userId);
    });
    new RealtimeSocketConnection(socket, services);
  });
  // Close upgraded connections before Fastify waits for its HTTP server to close.
  return () => { io.disconnectSockets(true); io.engine.close(); };
}
