import type { ArcadeCommand, ArcadeState } from './room-arcade.js';

export const ROOM_ACTIVITY_KINDS = [
  'chess', 'pool', 'color-cards', 'holdem', 'table-tennis', 'draw-battle', 'word',
  'retro-party', 'party-cards', 'lawn-bowls', 'shuffleboard', 'cornhole', 'mini-golf',
  'piano', 'whiteboard', 'web-view', 'cosmic-kart', 'blast-arena',
] as const;

export type RoomActivityKind = typeof ROOM_ACTIVITY_KINDS[number];
export type ActivityPoint = { x: number; y: number };
export type ActivityStroke = { id: string; color: string; width: number; points: ActivityPoint[] };
export type ActivityPlayer = { id: string; name: string };
export type ActivityPiece = { id: string; x: number; y: number; color: string; kind: string };
export type ActivityCard = { id: string; suit?: string; value: string; color?: string };

export type RoomActivityState =
  | ArcadeState
  | { type: 'chess'; board: string[]; turnId: string | null; castling: string; enPassant: number | null; winnerId: string | null; check: boolean }
  | { type: 'table'; width: number; height: number; pieces: ActivityPiece[]; turnId: string | null; scores: Record<string, number>; goal?: ActivityPoint; obstacles?: { x: number; y: number; width: number; height: number }[]; winnerId: string | null; lastShot?: { from: ActivityPoint; to: ActivityPoint } }
  | { type: 'cards'; turnId: string | null; hand: ActivityCard[]; handCounts: Record<string, number>; discard: ActivityCard | null; deckCount: number; community: ActivityCard[]; pot: number; chips: Record<string, number>; currentBet: number; toCall: number; phase: string; winnerId: string | null; revealedHands?: Record<string, ActivityCard[]> }
  | { type: 'drawing'; strokes: ActivityStroke[]; turnId: string | null; prompt: string | null; round: number; scores: Record<string, number>; guesses: { playerId: string; text: string }[]; winnerId: string | null }
  | { type: 'word'; turnId: string | null; pattern: string; guesses: string[]; remaining: number; round: number; winnerId: string | null }
  | { type: 'party'; turnId: string | null; prompt: string; swatch?: string; options: string[]; submissions: Record<string, string>; scores: Record<string, number>; round: number; phase: string; winnerId: string | null }
  | { type: 'piano'; note: { pitch: number; playerId: string; at: number; sequence: number } | null; notes: { pitch: number; playerId: string; at: number; sequence: number }[] }
  | { type: 'whiteboard'; strokes: ActivityStroke[] }
  | { type: 'web-view'; url: string | null; updatedBy: string | null };

export type RoomActivityCommand =
  | ArcadeCommand
  | { type: 'join' | 'leave' | 'start' | 'end' | 'reset' }
  | { type: 'chess-move'; from: number; to: number; promotion?: 'q' | 'r' | 'b' | 'n' }
  | { type: 'shot'; from: ActivityPoint; to: ActivityPoint; power: number }
  | { type: 'card'; cardId: string; color?: string }
  | { type: 'draw-card' | 'fold' | 'check' | 'call' }
  | { type: 'raise'; amount: number }
  | { type: 'stroke'; stroke: ActivityStroke }
  | { type: 'erase-strokes'; strokeIds: string[] }
  | { type: 'clear' | 'undo' }
  | { type: 'guess' | 'answer'; text: string }
  | { type: 'vote'; playerId: string }
  | { type: 'note'; pitch: number }
  | { type: 'navigate'; url: string };

export type RoomActivitySession = {
  id: string;
  kind: RoomActivityKind;
  revision: number;
  hostId: string;
  viewerId: string;
  players: ActivityPlayer[];
  status: 'lobby' | 'active' | 'finished';
  state: RoomActivityState | null;
};

export type RoomActivityResponse = { session: RoomActivitySession | null };
export type RoomActivityCommandRequest = { expectedRevision: number; command: RoomActivityCommand };
