import { Injectable, ServiceUnavailableException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { RoomMessageMutationEvent, RoomTypingEvent } from '../../../../packages/contracts/room-messages.js';
import { MAX_ROOM_CAPACITY } from '../../../../packages/contracts/room-capacity.js';
import type { PlaybackSnapshot, QueueState } from './playback.service.js';
import { DatabaseService } from '../database/database.service.js';
import { RoomEventRedis, type RoomRelayEvent } from './room-event-redis.js';
import { refreshRoomRelay } from './room-event-refresh.js';

export type RoomStreamEvent =
  | { event: 'snapshot'; sequence: number; revision: number; data: { playback: PlaybackSnapshot; serverTime: Date } }
  | { event: 'queue'; sequence: number; revision: number; data: QueueState }
  | { event: 'messages'; sequence: number; revision: number; data: { latestMessageSequence: number } }
  | { event: 'message-change'; sequence: number; revision: number; data: RoomMessageMutationEvent }
  | { event: 'message-reactions'; sequence: number; revision: number; data: { revision: number } }
  | { event: 'message-reads'; sequence: number; revision: number; data: { revision: number } }
  | { event: 'members'; sequence: number; revision: number; data: { revision: number } }
  | {
    event: 'typing';
    sequence: number;
    revision: number;
    data: RoomTypingEvent;
    excludedUserIds: ReadonlySet<string>;
  };

type RoomStream = {
  events: Subject<RoomStreamEvent>;
  subscribers: number;
  sequence: number;
  latestPlaybackRevision: number;
  latestQueueRevision: number;
  latestMessageSequence: number;
  latestMessageMutationRevision: number;
  latestMessageReactionRevision: number;
  latestMessageReadRevision: number;
  latestMembersRevision: number;
  latestTypingRevision: number;
  lastSyncAt: number;
};
type StreamTermination = (reason: 'revoked' | 'unavailable') => void;

const MAX_TOTAL_STREAMS = 500;
// Supports one playback and one chat SSE stream for each maximum-size room member.
const MAX_STREAMS_PER_ROOM = MAX_ROOM_CAPACITY * 2;
const MAX_STREAMS_PER_USER = 10;

@Injectable()
export class RoomEventHub implements OnModuleInit, OnModuleDestroy {
  private readonly streams = new Map<string, RoomStream>();
  private readonly subscribersByUser = new Map<string, number>();
  private readonly revocationCallbacks = new Map<string, Map<string, Set<StreamTermination>>>();
  private totalSubscribers = 0;
  private readonly relay?: RoomEventRedis;
  private readonly remoteWork = new Map<string, { tail: Promise<void>; count: number }>();
  private syncTimer?: ReturnType<typeof setInterval>;
  private syncCursor = 0;

  constructor(private readonly database: DatabaseService) {
    const url = process.env.REDIS_URL?.trim();
    if (url) this.relay = new RoomEventRedis(url);
  }

  onModuleInit() {
    if (!this.relay) return;
    this.relay?.start(
      (event) => this.receive(event),
      () => { for (const roomId of [...this.streams.keys()]) this.disconnectRoom(roomId); },
      () => { for (const stream of this.streams.values()) stream.lastSyncAt = 0; },
    );
    // Pub/Sub is transient. Reconcile active streams to recover a missed publish.
    this.syncTimer = setInterval(() => this.syncActiveStreams(), 1_000);
    this.syncTimer.unref();
  }

  private syncActiveStreams() {
    if (!this.relay?.ready || !this.streams.size) return;
    const entries = [...this.streams.entries()];
    let checked = 0;
    let scheduled = 0;
    while (checked < entries.length && scheduled < 10) {
      const [roomId, stream] = entries[this.syncCursor % entries.length]!;
      this.syncCursor = (this.syncCursor + 1) % entries.length;
      checked++;
      if (Date.now() - stream.lastSyncAt < 30_000) continue;
      stream.lastSyncAt = Date.now();
      this.receive({ kind: 'sync', roomId });
      scheduled++;
    }
  }

  onModuleDestroy() {
    if (this.syncTimer) clearInterval(this.syncTimer);
    this.relay?.close();
  }

  private receive(event: RoomRelayEvent | { kind: 'sync'; roomId: string }) {
    if (event.kind === 'revoke-user') { this.revokeUser(event.roomId, event.userId, false); return; }
    if (event.kind === 'revoke-room') { this.revokeRoom(event.roomId, false); return; }
    if (!this.streams.has(event.roomId)) return;
    // This wake-up contains no reader identity or counts. Clients fetch authorized counts.
    if (event.kind === 'message-reads') { this.publishMessageReads(event.roomId, false); return; }
    const work = this.remoteWork.get(event.roomId) ?? { tail: Promise.resolve(), count: 0 };
    if (work.count >= 64) { this.disconnectRoom(event.roomId); return; }
    work.count++;
    this.remoteWork.set(event.roomId, work);
    work.tail = work.tail.then(async () => {
      if (!this.streams.has(event.roomId)) return;
      const state = await refreshRoomRelay(this.database, event);
      if (!state) { this.revokeRoom(event.roomId, false); return; }
      for (const userId of [...(this.revocationCallbacks.get(event.roomId)?.keys() ?? [])]) {
        if (!state.members.has(userId)) this.revokeUser(event.roomId, userId, false);
      }
      switch (event.kind) {
        case 'sync':
          if (state.playback) this.publishSnapshot(event.roomId, state.playback, new Date(), false);
          if (state.queue) this.publishQueue(event.roomId, state.queue, false);
          if (state.latestMessage) this.publishMessages(event.roomId, state.latestMessage, false);
          this.publishMessageMutation(event.roomId, false);
          this.publishMessageReactions(event.roomId, false);
          this.publishMembers(event.roomId, false);
          break;
        case 'snapshot': if (state.playback) this.publishSnapshot(event.roomId, state.playback, new Date(), false); break;
        case 'queue': if (state.queue) this.publishQueue(event.roomId, state.queue, false); break;
        case 'messages': this.publishMessages(event.roomId, event.sequence, false); break;
        case 'message-change': this.publishMessageMutation(event.roomId, false); break;
        case 'message-reactions': this.publishMessageReactions(event.roomId, false); break;
        case 'members': this.publishMembers(event.roomId, false); break;
        case 'typing':
          if (state.typing && Math.abs(Date.now() - event.at) < 15_000) {
            this.publishTyping(event.roomId, state.typing.data, state.typing.excluded, false);
          }
          break;
      }
    }).catch(() => { this.disconnectRoom(event.roomId); }).finally(() => {
      work.count--;
      if (!work.count) this.remoteWork.delete(event.roomId);
    });
  }

  subscribe(
    roomId: string,
    userId: string,
    listener: (event: RoomStreamEvent) => void,
    onTermination: StreamTermination,
  ): (() => void) | null {
    if (this.relay && !this.relay.ready) throw new ServiceUnavailableException('Room events are temporarily unavailable.');
    let stream = this.streams.get(roomId);
    if (
      this.totalSubscribers >= MAX_TOTAL_STREAMS ||
      (stream?.subscribers ?? 0) >= MAX_STREAMS_PER_ROOM ||
      (this.subscribersByUser.get(userId) ?? 0) >= MAX_STREAMS_PER_USER
    ) {
      return null;
    }

    if (!stream) {
      stream = {
        events: new Subject<RoomStreamEvent>(),
        subscribers: 0,
        sequence: 0,
        latestPlaybackRevision: 0,
        latestQueueRevision: 0,
        latestMessageSequence: 0,
        latestMessageMutationRevision: 0,
        latestMessageReactionRevision: 0,
        latestMessageReadRevision: 0,
        latestMembersRevision: 0,
        latestTypingRevision: 0,
        lastSyncAt: Date.now(),
      };
      this.streams.set(roomId, stream);
    }

    const subscription = stream.events.subscribe(listener);
    stream.subscribers += 1;
    this.totalSubscribers += 1;
    this.subscribersByUser.set(userId, (this.subscribersByUser.get(userId) ?? 0) + 1);
    let roomRevocations = this.revocationCallbacks.get(roomId);
    if (!roomRevocations) {
      roomRevocations = new Map();
      this.revocationCallbacks.set(roomId, roomRevocations);
    }
    let userRevocations = roomRevocations.get(userId);
    if (!userRevocations) {
      userRevocations = new Set();
      roomRevocations.set(userId, userRevocations);
    }
    userRevocations.add(onTermination);
    let released = false;

    return () => {
      if (released) return;
      released = true;
      subscription.unsubscribe();
      stream!.subscribers -= 1;
      this.totalSubscribers -= 1;
      const userSubscribers = (this.subscribersByUser.get(userId) ?? 1) - 1;
      if (userSubscribers === 0) this.subscribersByUser.delete(userId);
      else this.subscribersByUser.set(userId, userSubscribers);
      userRevocations!.delete(onTermination);
      if (userRevocations!.size === 0) roomRevocations!.delete(userId);
      if (roomRevocations!.size === 0) this.revocationCallbacks.delete(roomId);
      if (stream!.subscribers === 0) {
        stream!.events.complete();
        this.streams.delete(roomId);
      }
    };
  }

  revokeUser(roomId: string, userId: string, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'revoke-user', roomId, userId });
    const callbacks = this.revocationCallbacks.get(roomId)?.get(userId);
    if (!callbacks) return;
    for (const revoke of [...callbacks]) revoke('revoked');
  }

  /** Ends every active SSE stream for a room that no longer exists. */
  revokeRoom(roomId: string, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'revoke-room', roomId });
    const roomRevocations = this.revocationCallbacks.get(roomId);
    if (!roomRevocations) return;
    for (const callbacks of roomRevocations.values()) {
      for (const revoke of [...callbacks]) revoke('revoked');
    }
  }

  private disconnectRoom(roomId: string) {
    const roomCallbacks = this.revocationCallbacks.get(roomId);
    if (!roomCallbacks) return;
    for (const callbacks of [...roomCallbacks.values()]) {
      for (const close of [...callbacks]) close('unavailable');
    }
  }

  publishSnapshot(roomId: string, playback: PlaybackSnapshot, serverTime: Date, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'snapshot', roomId });
    const stream = this.streams.get(roomId);
    if (!stream || playback.revision <= stream.latestPlaybackRevision) return;
    stream.latestPlaybackRevision = playback.revision;
    stream.events.next({
      event: 'snapshot',
      sequence: ++stream.sequence,
      revision: playback.revision,
      data: { playback, serverTime },
    });
  }

  publishQueue(roomId: string, queue: QueueState, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'queue', roomId });
    const stream = this.streams.get(roomId);
    if (!stream || queue.revision <= stream.latestQueueRevision) return;
    stream.latestQueueRevision = queue.revision;
    stream.events.next({
      event: 'queue',
      sequence: ++stream.sequence,
      revision: queue.revision,
      data: queue,
    });
  }

  /** Publishes a transient wake-up; durable chat content remains in the message history endpoint. */
  publishMessages(roomId: string, latestMessageSequence: number, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'messages', roomId, sequence: latestMessageSequence });
    const stream = this.streams.get(roomId);
    if (!stream || latestMessageSequence <= stream.latestMessageSequence) return;
    stream.latestMessageSequence = latestMessageSequence;
    stream.events.next({
      event: 'messages',
      sequence: ++stream.sequence,
      revision: latestMessageSequence,
      data: { latestMessageSequence },
    });
  }

  /** Publishes a room-level invalidation without exposing message or author identity. */
  publishMessageMutation(roomId: string, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'message-change', roomId });
    const stream = this.streams.get(roomId);
    if (!stream) return;
    const revision = ++stream.latestMessageMutationRevision;
    stream.events.next({
      event: 'message-change',
      sequence: ++stream.sequence,
      revision,
      data: { changed: true },
    });
  }

  /** Publishes a transient wake-up; reaction totals are fetched from the authorized API. */
  publishMessageReactions(roomId: string, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'message-reactions', roomId });
    const stream = this.streams.get(roomId);
    if (!stream) return;
    const revision = ++stream.latestMessageReactionRevision;
    stream.events.next({
      event: 'message-reactions',
      sequence: ++stream.sequence,
      revision,
      data: { revision },
    });
  }

  /** Notify clients that author-scoped read counts may have changed. */
  publishMessageReads(roomId: string, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'message-reads', roomId });
    const stream = this.streams.get(roomId);
    if (!stream) return;
    const revision = ++stream.latestMessageReadRevision;
    stream.events.next({ event: 'message-reads', sequence: ++stream.sequence, revision, data: { revision } });
  }

  /** Publishes a low-payload roster invalidation; authorized clients fetch current membership. */
  publishMembers(roomId: string, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'members', roomId });
    const stream = this.streams.get(roomId);
    if (!stream) return;
    const revision = ++stream.latestMembersRevision;
    stream.events.next({
      event: 'members',
      sequence: ++stream.sequence,
      revision,
      data: { revision },
    });
  }

  /** Publishes transient room typing state without storing message drafts or relationships. */
  publishTyping(roomId: string, data: RoomTypingEvent, excludedUserIds: ReadonlySet<string>, relay = true): void {
    if (relay) this.relay?.publish({ kind: 'typing', roomId, userId: data.userId, isTyping: data.isTyping, at: Date.now() });
    const stream = this.streams.get(roomId);
    if (!stream) return;
    const revision = ++stream.latestTypingRevision;
    stream.events.next({
      event: 'typing',
      sequence: ++stream.sequence,
      revision,
      data,
      excludedUserIds,
    });
  }
}
