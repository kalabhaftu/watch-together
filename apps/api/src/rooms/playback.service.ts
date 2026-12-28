import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  Injectable,
} from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { DatabaseService, type ApplicationDatabase } from '../database/database.service.js';
import { roomMediaShares, roomPlayback, roomQueueItems } from '../database/schema.js';
import { readLocalFileQueueReference } from '../../../../packages/contracts/room-playback.js';
import type { PlaybackCompletionInput } from '../../../../packages/contracts/room-playback-completion.js';
import type { PlaybackCommand, PlaybackSnapshot } from './playback-contracts.js';
import { RoomEventHub } from './room-event-hub.js';
import {
  MAX_PLAYBACK_RATE,
  MAX_POSITION_MS,
  MIN_PLAYBACK_RATE,
  assertExpectedRevision,
  cleanLocalMediaTitle,
  cleanTitle,
  isTmdbCatalogPageUrl,
  nextRevision,
  validateRevision,
  validatePlayableSourceUrl,
} from './playback-validation.js';
import { assertPlaybackOwner, lockRoomForPlayback } from './playback-room-access.js';
import { assertPlaybackCommandAllowed } from './room-playback-permissions-access.js';
import { readPlayback } from './playback-query.js';
import { readQueueState } from './room-queue-data.js';
import { isRoomMediaHlsMasterUrl, isRoomMediaPlaybackUrl, roomMediaAssetIdForQueueUrl } from './room-media-url.js';
import { RoomLiveKitParticipantService } from './room-livekit-participant.service.js';
import { playbackPositionAt } from './playback-position.js';
import { lockRoomForGuestPlayback } from './room-guest-playback-access.js';
import { readGuestPlaybackCommand } from '../../../../packages/contracts/room-guest-playback.js';
import { recordRoomPlaybackActivity } from './room-playback-activity-writer.js';
import { isPlaybackCommandSatisfied } from './playback-command-state.js';
import { playbackRequestId } from './playback-input.js';
import { hashOpaqueToken } from '../auth/crypto.js';
import { findPlaybackRequest, playbackRequestReceipt, recordPlaybackRequest } from './playback-request-receipts.js';
import { readyRoomMediaQueueItems } from './room-media-playback-source.js';
import { readRoomHlsMasterPath, roomHlsMasterPath } from '../../../../packages/contracts/room-hls-relay.js';
import { RoomHlsRelayService } from './room-hls-relay.service.js';

export type { PlaybackCommand, PlaybackSnapshot, QueueItemView, QueueState } from './playback-contracts.js';

type LoadedPlaybackSource = {
  sourceKind: 'url' | 'local-file';
  sourceUrl: string | null;
  sourceFingerprint: string | null;
  localFileName: string | null;
  title: string;
};

@Injectable()
export class PlaybackService {
  constructor(
    private readonly database: DatabaseService,
    private readonly events: RoomEventHub,
    private readonly liveKitParticipants: RoomLiveKitParticipantService,
    private readonly hlsRelay: RoomHlsRelayService,
  ) {}

  async getPlayback(roomId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      return { playback: await readPlayback(tx, room.id), serverTime: new Date() };
    });
  }

  async streamState(roomId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'share');
      return {
        ...await readQueueState(tx, room.id, room.queueRevision),
        playback: await readPlayback(tx, room.id),
        serverTime: new Date(),
      };
    });
  }

  async revalidateMembership(roomId: string, userId: string): Promise<void> {
    await this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, userId, 'share');
    });
  }

  async command(roomId: string, userId: string, command: PlaybackCommand, requestId?: string) {
    return this.applyCommand(roomId, { kind: 'member', userId }, command, requestId);
  }

  async guestCommand(roomId: string, session: string | null, input: unknown) {
    const command = readGuestPlaybackCommand(input);
    if (!command) throw new BadRequestException('Invalid guest playback command.');
    return this.applyCommand(roomId, { kind: 'guest', session }, command, playbackRequestId(input));
  }

  private async applyCommand(
    roomId: string,
    actor: { kind: 'member'; userId: string } | { kind: 'guest'; session: string | null },
    command: PlaybackCommand,
    requestId?: string,
  ) {
    validateRevision(command.expectedRevision);
    let loadedSource: LoadedPlaybackSource | null = null;
    if (command.command === 'load') {
      if (command.source.kind === 'url') {
        const relay = readRoomHlsMasterPath(command.source.url);
        if (relay) {
          if (relay.roomId !== roomId) throw new BadRequestException('HLS relay belongs to another room.');
          loadedSource = { sourceKind: 'url', sourceUrl: command.source.url, sourceFingerprint: null,
            localFileName: null, title: cleanLocalMediaTitle(command.title) };
        } else {
          const url = new URL(validatePlayableSourceUrl(command.source.url));
          if (isRoomMediaPlaybackUrl(url.toString())) {
            throw new BadRequestException('Private media must be shared through the room media queue.');
          }
          loadedSource = {
            sourceKind: 'url',
            sourceUrl: url.toString(),
            sourceFingerprint: null,
            localFileName: null,
            title: cleanTitle(command.title, url),
          };
        }
      } else {
        loadedSource = {
          sourceKind: 'local-file',
          sourceUrl: null,
          sourceFingerprint: command.source.fingerprint.digestHex,
          localFileName: command.source.fileName ?? null,
          title: cleanLocalMediaTitle(command.title),
        };
      }
    }
    if (command.command === 'seek' && (!Number.isSafeInteger(command.positionMs) || command.positionMs < 0 || command.positionMs > MAX_POSITION_MS)) {
      throw new BadRequestException('positionMs must be a finite integer from 0 to 604800000.');
    }
    if (command.command === 'rate' && (!Number.isFinite(command.playbackRate) || command.playbackRate < MIN_PLAYBACK_RATE || command.playbackRate > MAX_PLAYBACK_RATE)) {
      throw new BadRequestException('playbackRate must be from 0.25 to 2.');
    }

    const relayCleanup: { previous: ReturnType<typeof readRoomHlsMasterPath> } = { previous: null };
    const result = await this.database.db.transaction(async (tx) => {
      if (actor.kind === 'member') {
        const room = await lockRoomForPlayback(tx, roomId, actor.userId, 'update');
        assertPlaybackCommandAllowed(room, actor.userId, command.command);
        if (command.command === 'load' && command.source.kind === 'url') {
          const relay = readRoomHlsMasterPath(command.source.url);
          if (relay) {
            assertPlaybackOwner(room, actor.userId);
          }
        }
      } else {
        await lockRoomForGuestPlayback(tx, roomId, actor.session);
      }
      const current = await readPlayback(tx, roomId);
      if (command.command === 'load' && current?.source.kind === 'url') {
        relayCleanup.previous = readRoomHlsMasterPath(current.source.url);
      }
      if (actor.kind === 'guest' && (!current || current.source.kind !== 'url' ||
        !current.source.url.startsWith('https://') || isRoomMediaPlaybackUrl(current.source.url))) {
        throw new ForbiddenException('This source is unavailable to guest viewers.');
      }
      // Reauthorize before replaying. Guest tokens have been validated by the room lock.
      const receipt = requestId ? playbackRequestReceipt(roomId, actor.kind === 'member' ? actor.userId : null,
        actor.kind === 'guest' && actor.session ? hashOpaqueToken(actor.session) : null, requestId, command) : null;
      if (receipt && await findPlaybackRequest(tx, receipt)) {
        if (!current) throw new ConflictException({ code: 'PLAYBACK_NOT_INITIALIZED', message: 'Playback is no longer available.' });
        return { playback: current, changed: false };
      }
      assertExpectedRevision(command.expectedRevision, current?.revision ?? 0);

      if (command.command !== 'load' && !current) {
        throw new ConflictException({ code: 'PLAYBACK_NOT_INITIALIZED', message: 'Load a source before controlling playback.' });
      }
      if (command.command === 'load' && command.source.kind === 'url' && actor.kind === 'member') {
        const relay = readRoomHlsMasterPath(command.source.url);
        if (relay) await this.hlsRelay.preparePublish(roomId, relay.sessionId, actor.userId);
      }
      // Keep the clock and revision stable when a current-revision command already holds.
      if (current && isPlaybackCommandSatisfied(current, command)) {
        if (receipt) await recordPlaybackRequest(tx, receipt);
        return { playback: current, changed: false };
      }
      const revision = nextRevision(current?.revision ?? 0);
      const updatedAt = new Date();
      const [previousSource] = command.command === 'load'
        ? await tx.select({ kind: roomPlayback.sourceKind, url: roomPlayback.sourceUrl, fingerprint: roomPlayback.sourceFingerprint })
          .from(roomPlayback).where(eq(roomPlayback.roomId, roomId)).limit(1)
        : [];
      let row: typeof roomPlayback.$inferSelect | undefined;
      if (current) {
        const values: Partial<typeof roomPlayback.$inferInsert> = { revision, updatedAt };
        if (command.command !== 'load' && command.command !== 'seek' && current.isPlaying) {
          values.positionMs = playbackPositionAt(current, updatedAt);
        }
        switch (command.command) {
          case 'load':
            values.sourceKind = loadedSource!.sourceKind;
            values.sourceUrl = loadedSource!.sourceUrl;
            values.sourceFingerprint = loadedSource!.sourceFingerprint;
            values.localFileName = loadedSource!.localFileName;
            values.streamSessionId = null;
            values.title = loadedSource!.title;
            values.positionMs = 0;
            values.isPlaying = false;
            values.playbackRate = 1;
            values.loop = false;
            values.currentQueueItemId = null;
            break;
          case 'play':
            values.isPlaying = true;
            break;
          case 'pause':
            values.isPlaying = false;
            break;
          case 'seek':
            values.positionMs = command.positionMs;
            break;
          case 'rate':
            values.playbackRate = command.playbackRate;
            break;
          case 'loop':
            values.loop = command.loop;
            break;
        }
        [row] = await tx.update(roomPlayback).set(values).where(eq(roomPlayback.roomId, roomId)).returning();
      } else {
        [row] = await tx.insert(roomPlayback).values({
          roomId,
          revision,
          sourceKind: loadedSource!.sourceKind,
          sourceUrl: loadedSource!.sourceUrl,
          sourceFingerprint: loadedSource!.sourceFingerprint,
          localFileName: loadedSource!.localFileName,
          streamSessionId: null,
          title: loadedSource!.title,
          positionMs: 0,
          isPlaying: false,
          playbackRate: 1,
          loop: false,
          currentQueueItemId: null,
          updatedAt,
        }).returning();
      }
      if (!row) throw new Error('Playback update did not return a snapshot');
      if (command.command === 'load') {
        if (!previousSource || previousSource.kind !== row.sourceKind || previousSource.url !== row.sourceUrl ||
          previousSource.fingerprint !== row.sourceFingerprint) {
          await recordRoomPlaybackActivity(tx, roomId, 'source_changed', 0, updatedAt);
        } else if (current) {
          if (current.isPlaying) await recordRoomPlaybackActivity(tx, roomId, 'paused', 0, updatedAt);
          if (playbackPositionAt(current, updatedAt) !== 0) await recordRoomPlaybackActivity(tx, roomId, 'seeked', 0, updatedAt);
          if (current.playbackRate !== 1) await recordRoomPlaybackActivity(tx, roomId, 'rate_changed', 0, updatedAt);
        }
      } else if (current) {
        const position = playbackPositionAt(current, updatedAt);
        if (command.command === 'play' && !current.isPlaying) await recordRoomPlaybackActivity(tx, roomId, 'played', position, updatedAt);
        if (command.command === 'pause' && current.isPlaying) await recordRoomPlaybackActivity(tx, roomId, 'paused', position, updatedAt);
        if (command.command === 'seek' && command.positionMs !== position) await recordRoomPlaybackActivity(tx, roomId, 'seeked', command.positionMs, updatedAt);
        if (command.command === 'rate' && command.playbackRate !== current.playbackRate) await recordRoomPlaybackActivity(tx, roomId, 'rate_changed', position, updatedAt);
      }
      if (command.command === 'load' && actor.kind === 'member') {
        // Keep the old publisher from transmitting after a source replacement.
        // Update the row first so a failed write never revokes a valid old session.
        await this.liveKitParticipants.revokePlaybackPublisher(roomId, actor.userId, current?.streamSessionId ?? null);
      }
      const snapshot = await readPlayback(tx, roomId);
      if (!snapshot) throw new Error('Playback update did not return a snapshot');
      if (receipt) await recordPlaybackRequest(tx, receipt);
      return { playback: snapshot, changed: true };
    });

    const serverTime = new Date();
    const previousRelay = relayCleanup.previous;
    if (result.changed && previousRelay &&
      (result.playback.source.kind !== 'url' || result.playback.source.url !== roomHlsMasterPath(previousRelay.roomId, previousRelay.sessionId))) {
      // The committed source already denies viewers access to the old session.
      // If cleanup is unavailable, its bounded TTL still expires the data.
      await this.hlsRelay.discardIfUnused(roomId, previousRelay.sessionId).catch(() => undefined);
    }
    if (result.changed) this.events.publishSnapshot(roomId, result.playback, serverTime);
    return { playback: result.playback, serverTime };
  }

  async completePlayback(roomId: string, userId: string, input: PlaybackCompletionInput) {
    validateRevision(input.expectedRevision);
    if (!Number.isSafeInteger(input.positionMs) || input.positionMs < 0 || input.positionMs > MAX_POSITION_MS) {
      throw new BadRequestException('positionMs must be a finite integer from 0 to 604800000.');
    }
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      const current = await readPlayback(tx, roomId);
      const receipt = input.requestId ? playbackRequestReceipt(roomId, userId, null, input.requestId,
        { command: 'playback-complete', expectedRevision: input.expectedRevision, positionMs: input.positionMs }) : null;
      if (receipt && await findPlaybackRequest(tx, receipt)) {
        if (!current) throw new ConflictException({ code: 'PLAYBACK_NOT_INITIALIZED', message: 'Playback is no longer available.' });
        return { playback: current, changed: false };
      }
      assertExpectedRevision(input.expectedRevision, current?.revision ?? 0);
      if (!current?.isPlaying || current.loop || current.streamSessionId) {
        throw new ConflictException({ code: 'PLAYBACK_NOT_COMPLETABLE', message: 'This playback cannot be completed.' });
      }

      // A direct source has no queue successor. An absent current item must
      // never be treated as the first item in the queue.
      let nextItem: typeof roomQueueItems.$inferSelect | undefined;
      if (current.currentQueueItemId) {
        const items = await tx.select().from(roomQueueItems).where(eq(roomQueueItems.roomId, roomId))
          .orderBy(asc(roomQueueItems.position));
        const index = items.findIndex((item) => item.id === current.currentQueueItemId);
        if (index >= 0) nextItem = items[index + 1];
      }
      let snapshot: PlaybackSnapshot;
      if (nextItem) {
        snapshot = await this.selectQueuePlayback(tx, roomId, userId, current, nextItem, true);
      } else {
        const updatedAt = new Date();
        await tx.update(roomPlayback).set({
          isPlaying: false, positionMs: input.positionMs, revision: nextRevision(current.revision), updatedAt,
        }).where(eq(roomPlayback.roomId, roomId));
        await recordRoomPlaybackActivity(tx, roomId, 'paused', input.positionMs, updatedAt);
        const paused = await readPlayback(tx, roomId);
        if (!paused) throw new Error('Playback update did not return a snapshot');
        snapshot = paused;
      }
      if (receipt) await recordPlaybackRequest(tx, receipt);
      return { playback: snapshot, changed: true };
    });
    const serverTime = new Date();
    if (result.changed) this.events.publishSnapshot(roomId, result.playback, serverTime);
    return { playback: result.playback, serverTime };
  }

  async nextQueueItem(roomId: string, userId: string, expectedRevision: number, itemId?: string, requestId?: string) {
    validateRevision(expectedRevision);
    const result = await this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, userId, 'update');
      assertPlaybackOwner(room, userId);
      const current = await readPlayback(tx, roomId);
      const receipt = requestId ? playbackRequestReceipt(roomId, userId, null, requestId,
        { command: 'queue-next', expectedRevision, ...(itemId ? { itemId } : {}) }) : null;
      if (receipt && await findPlaybackRequest(tx, receipt)) {
        if (!current) throw new ConflictException({ code: 'PLAYBACK_NOT_INITIALIZED', message: 'Playback is no longer available.' });
        return { playback: current, changed: false };
      }
      assertExpectedRevision(expectedRevision, current?.revision ?? 0);
      const items = await tx
        .select()
        .from(roomQueueItems)
        .where(eq(roomQueueItems.roomId, roomId))
        .orderBy(asc(roomQueueItems.position));
      if (items.length === 0) throw new ConflictException({ code: 'QUEUE_EMPTY', message: 'The room queue is empty.' });

      const currentIndex = current?.currentQueueItemId
        ? items.findIndex((item) => item.id === current.currentQueueItemId)
        : -1;
      const nextItem = itemId ? items.find((item) => item.id === itemId) : items[currentIndex + 1];
      if (itemId && !nextItem) throw new NotFoundException('This video is no longer in the queue.');
      if (!nextItem) throw new ConflictException({ code: 'NO_NEXT_ITEM', message: 'There is no next queue item.' });

      const snapshot = await this.selectQueuePlayback(tx, roomId, userId, current, nextItem, itemId === undefined);
      if (receipt) await recordPlaybackRequest(tx, receipt);
      return { playback: snapshot, changed: true };
    });

    const serverTime = new Date();
    if (result.changed) this.events.publishSnapshot(roomId, result.playback, serverTime);
    return { playback: result.playback, serverTime };
  }

  private async selectQueuePlayback(
    tx: Pick<ApplicationDatabase, 'select' | 'update' | 'insert' | 'delete'>,
    roomId: string,
    userId: string,
    current: PlaybackSnapshot | null,
    nextItem: typeof roomQueueItems.$inferSelect,
    playing: boolean,
  ): Promise<PlaybackSnapshot> {
    const localFileFingerprint = readLocalFileQueueReference(nextItem.sourceUrl);
    if (!localFileFingerprint && isTmdbCatalogPageUrl(nextItem.sourceUrl)) {
      throw new ConflictException({
        code: 'QUEUE_ITEM_NOT_PLAYABLE',
        message: 'This queue item is a catalog link. Remove it before continuing playback.',
      });
    }

    let selectedSourceUrl = nextItem.sourceUrl;
    if (!localFileFingerprint && isRoomMediaPlaybackUrl(nextItem.sourceUrl)) {
      const sharedAssetId = roomMediaAssetIdForQueueUrl(nextItem.sourceUrl, roomId);
      const [share] = sharedAssetId
        ? await tx
          .select({ queueItemId: roomMediaShares.queueItemId })
          .from(roomMediaShares)
          .where(and(
            eq(roomMediaShares.roomId, roomId),
            eq(roomMediaShares.queueItemId, nextItem.id),
            eq(roomMediaShares.assetId, sharedAssetId),
          ))
          .limit(1)
        : [];
      if (!share) {
        throw new ConflictException({
          code: 'QUEUE_ITEM_NOT_PLAYABLE',
          message: 'This private media share is no longer available. Remove it before continuing playback.',
        });
      }
      // Select the rendition once. Later processing changes must not alter the
      // source of an active playback revision or invalidate device consent.
      const readySource = (await readyRoomMediaQueueItems(tx, roomId, nextItem.id)).get(nextItem.id);
      if (!readySource && roomMediaAssetIdForQueueUrl(nextItem.sourceUrl, roomId) && isRoomMediaHlsMasterUrl(nextItem.sourceUrl)) {
        throw new ConflictException({
          code: 'QUEUE_ITEM_NOT_PLAYABLE',
          message: 'This private HLS rendition is no longer available. Remove it before continuing playback.',
        });
      }
      selectedSourceUrl = readySource ?? nextItem.sourceUrl;
    }

    const revision = nextRevision(current?.revision ?? 0);
    const updatedAt = new Date();
    const values = {
      roomId,
      revision,
      sourceKind: localFileFingerprint ? 'local-file' : 'url',
      sourceUrl: localFileFingerprint ? null : selectedSourceUrl,
      sourceFingerprint: localFileFingerprint?.digestHex ?? null,
      localFileName: localFileFingerprint ? nextItem.localFileName : null,
      streamSessionId: null,
      title: nextItem.title,
      positionMs: 0,
      isPlaying: playing,
      playbackRate: current?.playbackRate ?? 1,
      loop: current?.loop ?? false,
      currentQueueItemId: nextItem.id,
      updatedAt,
    };
    const [row] = current
      ? await tx.update(roomPlayback).set(values).where(eq(roomPlayback.roomId, roomId)).returning()
      : await tx.insert(roomPlayback).values(values).returning();
    if (!row) throw new Error('Playback update did not return a snapshot');
    if (!current || current.currentQueueItemId !== nextItem.id || playbackPositionAt(current, updatedAt) !== 0 || current.isPlaying !== playing) {
      await recordRoomPlaybackActivity(tx, roomId, 'queue_selected', 0, updatedAt);
    }
    // Queue advancement replaces the current source. Stop any local-file publisher
    // after the source update succeeds and before the transaction commits.
    await this.liveKitParticipants.revokePlaybackPublisher(roomId, userId, current?.streamSessionId ?? null);
    const snapshot = await readPlayback(tx, roomId);
    if (!snapshot) throw new Error('Playback update did not return a snapshot');
    return snapshot;
  }
}
