import { Injectable, NotFoundException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { and, asc, eq, isNull, lte } from 'drizzle-orm';
import { DatabaseService } from '../database/database.service.js';
import { directCalls } from '../database/schema.js';
import { DirectMessageConversationAccessService } from './direct-message-conversation-access.service.js';
import {
  CLEANUP_INTERVAL_MS, TOKEN_TTL_SECONDS, expireDirectCall, finishDirectCall, isOpenDirectCall,
} from './direct-call-record.js';
import { DirectCallTokenService } from './direct-call-token.service.js';

// Continue deleting the media room until all previously issued tokens have expired.
const TOKEN_GRACE_MS = (TOKEN_TTL_SECONDS + 30) * 1000;

@Injectable()
export class DirectCallMaintenanceService implements OnModuleInit, OnModuleDestroy {
  private timer?: ReturnType<typeof setInterval>;
  private running?: Promise<void>;

  constructor(
    private readonly database: DatabaseService,
    private readonly access: DirectMessageConversationAccessService,
    private readonly tokens: DirectCallTokenService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => this.schedule(), CLEANUP_INTERVAL_MS);
    this.timer.unref();
    this.schedule();
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    await this.running;
  }

  private schedule() {
    if (this.running) return;
    this.running = this.sweep().catch(() => {
      // Retry on the next tick. Never log provider errors or credentials.
    }).finally(() => { this.running = undefined; });
  }

  private async sweep() {
    const candidates = await this.database.db.select({ id: directCalls.id }).from(directCalls)
      .where(and(isNull(directCalls.providerCleanedAt), lte(directCalls.nextCheckAt, new Date())))
      .orderBy(asc(directCalls.nextCheckAt)).limit(50);
    for (let index = 0; index < candidates.length; index += 5) {
      await Promise.all(candidates.slice(index, index + 5).map(({ id }) => this.maintain(id).catch(() => {})));
    }
  }

  private async maintain(id: string) {
    const cleanup = await this.database.db.transaction(async (tx) => {
      const [candidate] = await tx.select().from(directCalls).where(eq(directCalls.id, id)).limit(1);
      if (!candidate) return null;
      let authorized = true;
      if (isOpenDirectCall(candidate)) {
        try {
          await this.access.authorizeInTransaction(tx, candidate.conversationId, candidate.callerId, true, true);
        } catch (error) {
          if (!(error instanceof NotFoundException)) throw error;
          authorized = false;
        }
      }
      const [locked] = await tx.select().from(directCalls).where(eq(directCalls.id, id)).for('update').limit(1);
      const now = new Date();
      if (!locked || locked.providerCleanedAt || locked.nextCheckAt > now) return null;
      let current = locked;
      if (isOpenDirectCall(current)) {
        current = authorized
          ? await expireDirectCall(tx, current, now)
          : await finishDirectCall(tx, current, current.status === 'ringing' ? 'cancelled' : 'ended', now);
      }
      await tx.update(directCalls).set({ nextCheckAt: new Date(now.getTime() + CLEANUP_INTERVAL_MS) })
        .where(eq(directCalls.id, id));
      return isOpenDirectCall(current) ? null : { endedAt: current.endedAt };
    });
    if (!cleanup) return;
    await this.tokens.deleteRoom(id);
    if (cleanup.endedAt && Date.now() >= cleanup.endedAt.getTime() + TOKEN_GRACE_MS) {
      await this.database.db.update(directCalls).set({ providerCleanedAt: new Date() })
        .where(eq(directCalls.id, id));
    }
  }
}
