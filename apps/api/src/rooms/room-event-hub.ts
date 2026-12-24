import { Injectable } from '@nestjs/common';
import { Subject } from 'rxjs';
import type { RoomMessageMutationEvent, RoomTypingEvent } from '../../../../packages/contracts/room-messages.js';
import type { PlaybackSnapshot, QueueState } from './playback.service.js';

export type RoomStreamEvent =
  | { event: 'snapshot'; sequence: number; revision: number; data: { playback: PlaybackSnapshot; serverTime: Date } }
  | { event: 'queue'; sequence: number; revision: number; data: QueueState }
  | { event: 'messages'; sequence: number; revision: number; data: { latestMessageSequence: number } }
  | { event: 'message-change'; sequence: number; revision: number; data: RoomMessageMutationEvent }
  | { event: 'message-reactions'; sequence: number; revision: number; data: { revision: number } }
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
  latestMembersRevision: number;
  latestTypingRevision: number;
};

const MAX_TOTAL_STREAMS = 500;
// Supports one playback and one chat SSE stream for each maximum-size room member.
const MAX_STREAMS_PER_ROOM = 100;
const MAX_STREAMS_PER_USER = 10;

@Injectable()
export class RoomEventHub {
  private readonly streams = new Map<string, RoomStream>();
  private readonly subscribersByUser = new Map<string, number>();
  private readonly revocationCallbacks = new Map<string, Map<string, Set<() => void>>>();
  private totalSubscribers = 0;

  subscribe(
    roomId: string,
    userId: string,
    listener: (event: RoomStreamEvent) => void,
    onRevoked: () => void,
  ): (() => void) | null {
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
        latestMembersRevision: 0,
        latestTypingRevision: 0,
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
    userRevocations.add(onRevoked);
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
      userRevocations!.delete(onRevoked);
      if (userRevocations!.size === 0) roomRevocations!.delete(userId);
      if (roomRevocations!.size === 0) this.revocationCallbacks.delete(roomId);
      if (stream!.subscribers === 0) {
        stream!.events.complete();
        this.streams.delete(roomId);
      }
    };
  }

  revokeUser(roomId: string, userId: string): void {
    const callbacks = this.revocationCallbacks.get(roomId)?.get(userId);
    if (!callbacks) return;
    for (const revoke of [...callbacks]) revoke();
  }

  /** Ends every active SSE stream for a room that no longer exists. */
  revokeRoom(roomId: string): void {
    const roomRevocations = this.revocationCallbacks.get(roomId);
    if (!roomRevocations) return;
    for (const callbacks of roomRevocations.values()) {
      for (const revoke of [...callbacks]) revoke();
    }
  }

  publishSnapshot(roomId: string, playback: PlaybackSnapshot, serverTime: Date): void {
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

  publishQueue(roomId: string, queue: QueueState): void {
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
  publishMessages(roomId: string, latestMessageSequence: number): void {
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
  publishMessageMutation(roomId: string): void {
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
  publishMessageReactions(roomId: string): void {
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

  /** Publishes a low-payload roster invalidation; authorized clients fetch current membership. */
  publishMembers(roomId: string): void {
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
  publishTyping(roomId: string, data: RoomTypingEvent, excludedUserIds: ReadonlySet<string>): void {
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
