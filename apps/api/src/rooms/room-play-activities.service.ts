import { ConflictException, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { ROOM_ACTIVITY_KINDS, type RoomActivityKind, type RoomActivityCommand, type RoomActivitySession, type RoomActivityState } from '../../../../packages/contracts/room-activities.js';
import { DatabaseService } from '../database/database.service.js';
import { profiles, roomMembers, roomPlayActivities } from '../database/schema.js';
import { lockRoomForPlayback } from './playback-room-access.js';
import { createChess, moveChess, type ChessGame } from './activity-chess.js';
import { createTable, shootTable, type TableGame } from './activity-table.js';
import { createCards, playColorCard, playPoker, cardView, type CardGame } from './activity-cards.js';
import { createSocial, playSocial, socialView, type SocialGame } from './activity-social.js';
import { createArcadeState, applyArcadeCommand } from './activity-arcade.js';
import type { ArcadeState } from '../../../../packages/contracts/room-arcade.js';

type Game = ChessGame | TableGame | CardGame | SocialGame | ArcadeState;
type Stored = { players: string[]; status: 'lobby'|'active'|'finished'; game: Game | null };
type Row = typeof roomPlayActivities.$inferSelect;
const free = new Set<RoomActivityKind>(['whiteboard','piano','web-view']);
const two = new Set<RoomActivityKind>(['chess','pool','table-tennis']);
const tables = new Set<RoomActivityKind>(['pool','table-tennis','lawn-bowls','shuffleboard','cornhole','mini-golf']);
const cards = new Set<RoomActivityKind>(['holdem','color-cards']);
export function activityKind(value: unknown): RoomActivityKind | null {
  return typeof value === 'string' && (ROOM_ACTIVITY_KINDS as readonly string[]).includes(value) ? value as RoomActivityKind : null;
}
function createGame(kind: RoomActivityKind, players: string[]): Game {
  return kind === 'cosmic-kart' || kind === 'blast-arena' ? createArcadeState(kind === 'cosmic-kart' ? 'kart' : 'arena', players) :
    kind === 'chess' ? createChess() : tables.has(kind) ? createTable(kind, players) :
    cards.has(kind) ? createCards(kind, players) : createSocial(kind, players);
}
function apply(game: Game, kind: RoomActivityKind, players: string[], host: string, actor: string, command: RoomActivityCommand): Game | null {
  if (game.type === 'arcade') return command.type === 'arcade-move' ? applyArcadeCommand(game, actor, command) : null;
  if (game.type === 'chess' && command.type === 'chess-move') return moveChess(game, players, actor, command.from, command.to, command.promotion);
  if (game.type === 'table' && command.type === 'shot') return command.from && command.to ? shootTable(game, kind, players, actor, command.from, command.to, command.power) : null;
  if (game.type === 'cards') {
    if (kind === 'color-cards') {
      if (command.type === 'card') return playColorCard(game, players, actor, command.cardId, command.color);
      if (command.type === 'draw-card') return playColorCard(game, players, actor, null);
    } else {
      if (command.type === 'fold' || command.type === 'check' || command.type === 'call') return playPoker(game, players, actor, command.type);
      if (command.type === 'raise') return playPoker(game, players, actor, 'raise', command.amount);
    }
    return null;
  }
  if (game.type !== 'table' && game.type !== 'chess' &&
    ['stroke','erase-strokes','clear','undo','guess','answer','vote','note','navigate'].includes(command.type)) {
    return playSocial(game, kind, players, host, actor, command as Parameters<typeof playSocial>[5]);
  }
  return null;
}
function view(game: Game, kind: RoomActivityKind, players: string[], actor: string): RoomActivityState {
  if (game.type === 'arcade') return game;
  if (game.type === 'chess') return { type: 'chess', board: game.board, turnId: game.ended ? null : players[game.turn] ?? null, castling: game.castling, enPassant: game.enPassant, winnerId: game.winnerId, check: game.check };
  if (game.type === 'table') return { type: 'table', width: 1000, height: 600, pieces: game.pieces, turnId: game.ended ? null : players[game.turn] ?? null, scores: game.scores, goal: game.goal, obstacles: game.obstacles, winnerId: game.winnerId, lastShot: game.lastShot };
  if (game.type === 'cards') return cardView(game, players, actor);
  return socialView(game, kind, players, actor);
}
@Injectable()
export class RoomPlayActivitiesService {
  constructor(private readonly database: DatabaseService) {}
  private async present(tx: Parameters<Parameters<DatabaseService['db']['transaction']>[0]>[0], row: Row, actor: string): Promise<RoomActivitySession> {
    const stored = row.state as Stored, kind = activityKind(row.kind)!;
    const people = stored.players.length ? await tx.select({ id: profiles.userId, name: profiles.displayName }).from(profiles).where(inArray(profiles.userId, stored.players)) : [];
    return { id: row.id, kind, hostId: row.hostId, viewerId: actor, revision: row.revision, status: stored.status,
      players: stored.players.map((id) => ({ id, name: people.find((p) => p.id === id)?.name ?? 'Member' })),
      state: stored.game ? view(stored.game, kind, stored.players, actor) : null };
  }
  async current(roomId: string, actor: string) {
    return this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, actor, 'share');
      const [row] = await tx.select().from(roomPlayActivities).where(eq(roomPlayActivities.roomId, roomId)).limit(1).for('update');
      if (!row) return { session: null };
      const members = await tx.select({ id: roomMembers.userId }).from(roomMembers).where(eq(roomMembers.roomId, roomId));
      const ids = new Set(members.map((m) => m.id));
      const state = structuredClone(row.state as Stored);
      if (!state.players.some((id) => !ids.has(id))) {
        // Give additional players a short window to join after the last arrival.
        if (state.status === 'lobby' && state.players.length >= 2 &&
          Date.now() - row.updatedAt.getTime() >= 6000) {
          state.status = 'active';
          state.game = createGame(row.kind as RoomActivityKind, state.players);
          const [started] = await tx.update(roomPlayActivities)
            .set({ state, revision: row.revision + 1, updatedAt: new Date() })
            .where(eq(roomPlayActivities.roomId, roomId)).returning();
          return { session: await this.present(tx, started!, actor) };
        }
        return { session: await this.present(tx, row, actor) };
      }
      state.players = state.players.filter((id) => ids.has(id));
      const hostId = state.players.includes(row.hostId) ? row.hostId : state.players[0];
      if (!hostId) {
        await tx.delete(roomPlayActivities).where(eq(roomPlayActivities.roomId, roomId));
        return { session: null };
      }
      if (!free.has(row.kind as RoomActivityKind)) { state.status = 'lobby'; state.game = null; }
      else if (state.game && state.game.type !== 'table' && state.game.type !== 'chess' && state.game.type !== 'cards' && state.game.type !== 'arcade') state.game.turn = 0;
      const [updated] = await tx.update(roomPlayActivities).set({ state, hostId, revision: row.revision+1, updatedAt: new Date() })
        .where(eq(roomPlayActivities.roomId, roomId)).returning();
      return { session: await this.present(tx, updated!, actor) };
    });
  }
  async create(roomId: string, actor: string, kind: RoomActivityKind) {
    return this.database.db.transaction(async (tx) => {
      await lockRoomForPlayback(tx, roomId, actor, 'update');
      const [existing] = await tx.select().from(roomPlayActivities).where(eq(roomPlayActivities.roomId, roomId)).limit(1);
      if (existing) throw new ConflictException('An activity is already open.');
      const active = free.has(kind), players = [actor];
      const state: Stored = { players, status: active ? 'active' : 'lobby', game: active ? createGame(kind, players) : null };
      const [row] = await tx.insert(roomPlayActivities).values({ roomId, hostId: actor, kind, state }).returning();
      return { session: await this.present(tx, row!, actor) };
    });
  }
  async command(roomId: string, sessionId: string, actor: string, revision: number, command: RoomActivityCommand) {
    return this.database.db.transaction(async (tx) => {
      const room = await lockRoomForPlayback(tx, roomId, actor, 'update');
      const [row] = await tx.select().from(roomPlayActivities).where(and(eq(roomPlayActivities.roomId, roomId), eq(roomPlayActivities.id, sessionId))).limit(1);
      if (!row || row.revision !== revision) throw new ConflictException('Activity changed. Refresh and try again.');
      const kind = activityKind(row.kind)!, state = structuredClone(row.state as Stored);
      // Remove departed members before accepting any action. A competitive game must restart if its roster changed.
      const members = await tx.select({ id: roomMembers.userId }).from(roomMembers).where(eq(roomMembers.roomId, roomId));
      const ids = new Set(members.map((m) => m.id));
      if (state.players.some((id) => !ids.has(id))) {
        state.players = state.players.filter((id) => ids.has(id));
        if (!free.has(kind)) { state.status = 'lobby'; state.game = null; }
        else if (state.game && state.game.type !== 'table' && state.game.type !== 'chess' && state.game.type !== 'cards' && state.game.type !== 'arcade') {
          state.game.turn = 0;
        }
        const hostId = state.players.includes(row.hostId) ? row.hostId : state.players[0];
        if (!hostId) { await tx.delete(roomPlayActivities).where(eq(roomPlayActivities.roomId, roomId)); return { session: null }; }
        const [updated] = await tx.update(roomPlayActivities).set({ state, hostId, revision: row.revision+1, updatedAt: new Date() }).where(eq(roomPlayActivities.roomId, roomId)).returning();
        return { session: await this.present(tx, updated!, actor) };
      }
      if (command.type === 'end' && (actor === row.hostId || actor === room.ownerId)) {
        await tx.delete(roomPlayActivities).where(eq(roomPlayActivities.roomId, roomId)); return { session: null };
      }
      if (command.type === 'join' && !state.players.includes(actor) && (state.status === 'lobby' || free.has(kind)) && state.players.length < (two.has(kind) ? 2 : kind === 'cosmic-kart' || kind === 'blast-arena' ? 6 : 8)) state.players.push(actor);
      else if (command.type === 'leave' && state.players.includes(actor) && actor !== row.hostId) {
        state.players = state.players.filter((id) => id !== actor);
        if (!free.has(kind)) { state.status = 'lobby'; state.game = null; }
      } else if (command.type === 'start' && actor === row.hostId && state.status === 'lobby' && state.players.length >= 2) {
        state.status = 'active'; state.game = createGame(kind, state.players);
      } else if (command.type === 'reset' && actor === row.hostId && state.status === 'finished') {
        state.status = free.has(kind) ? 'active' : 'lobby'; state.game = free.has(kind) ? createGame(kind, state.players) : null;
      } else if (state.status === 'active' && state.game && state.players.includes(actor)) {
        const next = apply(state.game, kind, state.players, row.hostId, actor, command);
        if (!next) throw new ConflictException('This activity action is unavailable.');
        state.game = next;
        if (next.type === 'arcade' ? !!next.winnerId : next.ended) state.status = 'finished';
      } else throw new ConflictException('This activity action is unavailable.');
      const [updated] = await tx.update(roomPlayActivities).set({ state, revision: row.revision+1, updatedAt: new Date() }).where(eq(roomPlayActivities.roomId, roomId)).returning();
      return { session: await this.present(tx, updated!, actor) };
    });
  }
}
