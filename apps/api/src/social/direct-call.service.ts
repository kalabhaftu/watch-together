import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import { DatabaseService } from '../database/database.service.js';
import { directCalls, directConversations, users } from '../database/schema.js';
import type { DirectCallStart } from '../../../../packages/contracts/direct-calls.js';
import {
  DirectMessageConversationAccessService,
  type DirectMessageTransaction,
} from './direct-message-conversation-access.service.js';
import {
  ACTIVE_DURATION_MS, CLEANUP_INTERVAL_MS, RING_DURATION_MS, expireDirectCall, finishDirectCall,
  isOpenDirectCall, serializeDirectCall, type DirectCallRow,
} from './direct-call-record.js';
import { DirectCallTokenService } from './direct-call-token.service.js';
import { DirectMessageEventsHub } from './direct-message-events-hub.js';

// Literal statuses let PostgreSQL use the partial participant indexes with generic plans.
const OPEN_CALL = sql`${directCalls.status} IN ('ringing', 'active')`;

@Injectable()
export class DirectCallService {
  constructor(
    private readonly database: DatabaseService,
    private readonly access: DirectMessageConversationAccessService,
    private readonly tokens: DirectCallTokenService,
    private readonly limits: AuthRateLimiter,
    private readonly events: DirectMessageEventsHub,
  ) {}

  async openForUser(userId: string) {
    await this.limits.consumeShared('direct-call-open', userId, 90, 60_000);
    const candidates = await this.database.db.select({ id: directCalls.id }).from(directCalls)
      .where(and(
        or(eq(directCalls.callerId, userId), eq(directCalls.calleeId, userId)),
        OPEN_CALL, gt(directCalls.expiresAt, new Date()),
      )).orderBy(desc(directCalls.createdAt)).limit(50);
    const calls = [];
    for (const candidate of candidates) {
      try {
        const { call } = await this.read(candidate.id, userId);
        if (call.status === 'ringing' || call.status === 'active') calls.push(call);
      } catch (error) {
        if (!(error instanceof NotFoundException)) throw error;
      }
    }
    return { calls };
  }

  async current(conversationId: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      await this.access.authorizeInTransaction(tx, conversationId, userId, true, true);
      const [row] = await tx.select().from(directCalls).where(and(
        eq(directCalls.conversationId, conversationId), OPEN_CALL,
      )).for('update').limit(1);
      if (!row) return { call: null };
      const current = await expireDirectCall(tx, row, new Date());
      return { call: isOpenDirectCall(current) ? serializeDirectCall(current) : null };
    });
  }

  async start(conversationId: string, userId: string, input: DirectCallStart) {
    await this.limits.consumeShared('direct-call-start', userId, 15, 60_000);
    this.tokens.requireConfiguration();
    const result = await this.database.db.transaction(async (tx) => {
      // Start takes exclusive locks before any shared locks. This serializes starts
      // involving either participant, including starts in different conversations.
      const [conversation] = await tx.select({
        userOneId: directConversations.userOneId, userTwoId: directConversations.userTwoId,
      }).from(directConversations).where(and(eq(directConversations.id, conversationId), or(
        eq(directConversations.userOneId, userId), eq(directConversations.userTwoId, userId),
      ))).limit(1);
      if (!conversation) throw new NotFoundException('Conversation not found.');
      const participants = [conversation.userOneId, conversation.userTwoId];
      const lockedUsers = await tx.select({ id: users.id }).from(users)
        .where(inArray(users.id, participants)).orderBy(asc(users.id)).for('update');
      if (lockedUsers.length !== 2) throw new NotFoundException('Conversation not found.');
      const { peerId } = await this.access.authorizeInTransaction(tx, conversationId, userId, true, true);
      const [existing] = await tx.select().from(directCalls).where(eq(directCalls.id, input.requestId)).limit(1);
      if (existing) {
        if (existing.conversationId !== conversationId || existing.callerId !== userId || existing.kind !== input.kind) {
          throw new ConflictException('Call request identifier is already in use.');
        }
        return { call: serializeDirectCall(await expireDirectCall(tx, existing, new Date())) };
      }
      const [open] = await tx.select().from(directCalls).where(and(
        eq(directCalls.conversationId, conversationId), OPEN_CALL,
      )).for('update').limit(1);
      const now = new Date();
      if (open && isOpenDirectCall(await expireDirectCall(tx, open, now))) {
        throw new ConflictException('A call is already in progress.');
      }
      const [busy] = await tx.select({ id: directCalls.id }).from(directCalls).where(and(
        OPEN_CALL, gt(directCalls.expiresAt, now),
        or(inArray(directCalls.callerId, participants), inArray(directCalls.calleeId, participants)),
      )).limit(1);
      if (busy) throw new ConflictException('A participant is already in a call.');
      const [created] = await tx.insert(directCalls).values({
        id: input.requestId, conversationId, callerId: userId, calleeId: peerId,
        kind: input.kind, createdAt: now, expiresAt: new Date(now.getTime() + RING_DURATION_MS),
        nextCheckAt: new Date(now.getTime() + CLEANUP_INTERVAL_MS),
      }).onConflictDoNothing().returning();
      if (!created) throw new ConflictException('Call request identifier is already in use.');
      return { call: serializeDirectCall(created) };
    });
    this.publishChange(result.call);
    return result;
  }

  async read(id: string, userId: string) {
    return this.database.db.transaction(async (tx) => {
      const row = await this.lockAuthorized(tx, id, userId);
      return { call: serializeDirectCall(await expireDirectCall(tx, row, new Date())) };
    });
  }

  async act(id: string, userId: string, action: 'accept' | 'decline' | 'end') {
    const result = await this.database.db.transaction(async (tx) => {
      const row = await this.lockAuthorized(tx, id, userId);
      const now = new Date();
      const current = await expireDirectCall(tx, row, now);
      if (!isOpenDirectCall(current)) return { call: serializeDirectCall(current) };
      if (action === 'accept') {
        if (userId !== current.calleeId) throw new NotFoundException('Call not found.');
        if (current.status === 'active') return { call: serializeDirectCall(current) };
        const [accepted] = await tx.update(directCalls).set({
          status: 'active', acceptedAt: now, expiresAt: new Date(now.getTime() + ACTIVE_DURATION_MS),
          nextCheckAt: new Date(now.getTime() + CLEANUP_INTERVAL_MS),
        }).where(eq(directCalls.id, id)).returning();
        return { call: serializeDirectCall(accepted!) };
      }
      if (action === 'decline') {
        if (userId !== current.calleeId || current.status !== 'ringing') {
          throw new ConflictException('Only a ringing call can be declined by its recipient.');
        }
        return { call: serializeDirectCall(await finishDirectCall(tx, current, 'declined', now)) };
      }
      if (current.status === 'ringing' && userId !== current.callerId) {
        throw new ConflictException('Decline a ringing call before ending it.');
      }
      return { call: serializeDirectCall(await finishDirectCall(
        tx, current, current.status === 'ringing' ? 'cancelled' : 'ended', now,
      )) };
    });
    this.publishChange(result.call);
    return result;
  }

  private publishChange(call: { conversationId: string; callerId: string; calleeId: string }) {
    this.events.publishAccountCallChanged(call.callerId, call.conversationId);
    this.events.publishAccountCallChanged(call.calleeId, call.conversationId);
  }

  async token(id: string, userId: string) {
    await this.limits.consumeShared('direct-call-token', userId, 60, 60_000);
    const result = await this.database.db.transaction(async (tx) => {
      const row = await this.lockAuthorized(tx, id, userId);
      const current = await expireDirectCall(tx, row, new Date());
      if (current.status !== 'active') return null;
      // User, conversation and call locks fence authorization and call termination during issuance.
      return this.tokens.issue(current, userId);
    });
    if (!result) throw new ConflictException('Call is not active.');
    return result;
  }

  private async lockAuthorized(tx: DirectMessageTransaction, id: string, userId: string): Promise<DirectCallRow> {
    const [candidate] = await tx.select({ conversationId: directCalls.conversationId })
      .from(directCalls).where(and(eq(directCalls.id, id), or(
        eq(directCalls.callerId, userId), eq(directCalls.calleeId, userId),
      ))).limit(1);
    if (!candidate) throw new NotFoundException('Call not found.');
    await this.access.authorizeInTransaction(tx, candidate.conversationId, userId, true, true);
    const [row] = await tx.select().from(directCalls).where(eq(directCalls.id, id)).for('update').limit(1);
    if (!row) throw new NotFoundException('Call not found.');
    return row;
  }
}
