import {
  ROOM_ACTIVITY_KINDS,
  type RoomActivityCommand,
  type RoomActivityResponse,
} from './room-activities';
import { readArcadeCommand, isArcadeState } from './room-arcade-validation';

type RecordValue = Record<string, unknown>;
const record = (v: unknown): v is RecordValue => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const id = (v: unknown): v is string => text(v, 128) && /^[a-zA-Z0-9_-]+$/.test(v) &&
  !['__proto__', 'prototype', 'constructor'].includes(v);
const number = (v: unknown, min: number, max: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
const integer = (v: unknown, min: number, max: number): v is number =>
  number(v, min, max) && Number.isSafeInteger(v);
const nullableId = (v: unknown) => v === null || id(v);
const list = (v: unknown, max: number, check: (item: unknown) => boolean): boolean =>
  Array.isArray(v) && v.length <= max && v.every(check);
const point = (v: unknown) => record(v) && number(v.x, 0, 1000) && number(v.y, 0, 600);
const stroke = (v: unknown) => record(v) && id(v.id) && typeof v.color === 'string' &&
  /^#[0-9a-f]{6}$/i.test(v.color) && number(v.width, 1, 24) &&
  list(v.points, 128, point) && Array.isArray(v.points) && v.points.length > 0;
const keys = (v: RecordValue, allowed: string[]) => Object.keys(v).every(k => allowed.includes(k));
const safeUrl = (v: unknown) => {
  if (!text(v, 2048)) return false;
  try {
    const url = new URL(v);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port &&
      url.hostname.includes('.') && !/^[\d.]+$/.test(url.hostname) &&
      !url.hostname.includes(':') && !/\.(localhost|local|internal|test|invalid)$/i.test(url.hostname);
  } catch { return false; }
};

export function readRoomActivityCommand(value: unknown): RoomActivityCommand | null {
  if (!record(value) || typeof value.type !== 'string') return null;
  if (value.type === 'arcade-move') return readArcadeCommand(value);
  let valid = false;
  switch (value.type) {
    case 'join': case 'leave': case 'start': case 'end': case 'reset':
    case 'draw-card': case 'fold': case 'check': case 'call': case 'clear': case 'undo':
      valid = keys(value, ['type']); break;
    case 'chess-move':
      valid = keys(value, ['type', 'from', 'to', 'promotion']) && integer(value.from, 0, 63) &&
        integer(value.to, 0, 63) && (value.promotion === undefined || ['q', 'r', 'b', 'n'].includes(String(value.promotion)));
      break;
    case 'shot':
      valid = keys(value, ['type', 'from', 'to', 'power']) && point(value.from) && point(value.to) && number(value.power, 1, 100); break;
    case 'card':
      valid = keys(value, ['type', 'cardId', 'color']) && id(value.cardId) &&
        (value.color === undefined || ['red', 'blue', 'green', 'yellow'].includes(String(value.color))); break;
    case 'raise': valid = keys(value, ['type', 'amount']) && integer(value.amount, 1, 10000); break;
    case 'stroke': valid = keys(value, ['type', 'stroke']) && stroke(value.stroke); break;
    case 'erase-strokes': valid = keys(value, ['type', 'strokeIds']) && Array.isArray(value.strokeIds) &&
      value.strokeIds.length > 0 && list(value.strokeIds, 250, id); break;
    case 'guess': case 'answer': valid = keys(value, ['type', 'text']) && text(value.text, 80) && value.text.trim().length > 0; break;
    case 'vote': valid = keys(value, ['type', 'playerId']) && id(value.playerId); break;
    case 'note': valid = keys(value, ['type', 'pitch']) && integer(value.pitch, 21, 108); break;
    case 'navigate': valid = keys(value, ['type', 'url']) && safeUrl(value.url); break;
  }
  return valid ? value as RoomActivityCommand : null;
}

function dictionary(v: unknown, check: (item: unknown) => boolean): boolean {
  return record(v) && Object.keys(v).length <= 8 && Object.entries(v).every(([k, item]) => id(k) && check(item));
}
const score = (v: unknown) => integer(v, 0, 1000000);
const card = (v: unknown) => record(v) && id(v.id) && text(v.value, 20) &&
  (v.suit === undefined || text(v.suit, 20)) && (v.color === undefined || text(v.color, 20));
const note = (v: unknown) => record(v) && integer(v.pitch, 21, 108) && id(v.playerId) &&
  number(v.at, 0, Number.MAX_SAFE_INTEGER) && integer(v.sequence, 1, Number.MAX_SAFE_INTEGER);
function stateValid(v: unknown): boolean {
  if (!record(v)) return false;
  switch (v.type) {
    case 'chess':
      return list(v.board, 64, p => typeof p === 'string' && /^[KQRBNPkqrbnp.]?$/.test(p)) &&
        Array.isArray(v.board) && v.board.length === 64 && nullableId(v.turnId) &&
        typeof v.castling === 'string' && /^[KQkq-]{0,4}$/.test(v.castling) &&
        (v.enPassant === null || integer(v.enPassant, 0, 63)) && nullableId(v.winnerId) && typeof v.check === 'boolean';
    case 'table':
      return v.width === 1000 && v.height === 600 && nullableId(v.turnId) && nullableId(v.winnerId) &&
        dictionary(v.scores, score) && list(v.pieces, 64, p => record(p) && text(p.id, 160) &&
          point(p) && typeof p.color === 'string' && /^#[0-9a-f]{6}$/i.test(p.color) && text(p.kind, 32)) &&
        (v.goal === undefined || point(v.goal)) &&
        (v.obstacles === undefined || list(v.obstacles, 32, o => record(o) && point(o) &&
          number(o.width, 1, 1000) && number(o.height, 1, 600))) &&
        (v.lastShot === undefined || record(v.lastShot) && point(v.lastShot.from) && point(v.lastShot.to));
    case 'cards':
      return nullableId(v.turnId) && list(v.hand, 100, card) && dictionary(v.handCounts, score) &&
        (v.discard === null || card(v.discard)) && score(v.deckCount) && list(v.community, 5, card) &&
        score(v.pot) && dictionary(v.chips, score) && score(v.currentBet) && score(v.toCall) && text(v.phase, 32) &&
        nullableId(v.winnerId) && (v.revealedHands === undefined || dictionary(v.revealedHands, h => list(h, 100, card)));
    case 'drawing':
      return list(v.strokes, 250, stroke) && nullableId(v.turnId) && (v.prompt === null || text(v.prompt, 100)) &&
        score(v.round) && dictionary(v.scores, score) && nullableId(v.winnerId) &&
        list(v.guesses, 20, g => record(g) && id(g.playerId) && text(g.text, 80));
    case 'word':
      return nullableId(v.turnId) && text(v.pattern, 100) && list(v.guesses, 26, g => typeof g === 'string' && /^[a-z]$/.test(g)) &&
        score(v.remaining) && score(v.round) && nullableId(v.winnerId);
    case 'party':
      return nullableId(v.turnId) && text(v.prompt, 200) && list(v.options, 32, o => text(o, 100)) &&
        (v.swatch === undefined || typeof v.swatch === 'string' && /^#[0-9a-f]{6}$/i.test(v.swatch)) &&
        dictionary(v.submissions, s => text(s, 100)) && dictionary(v.scores, score) &&
        score(v.round) && text(v.phase, 32) && nullableId(v.winnerId);
    case 'piano': return (v.note === null || note(v.note)) && list(v.notes, 32, note);
    case 'whiteboard': return list(v.strokes, 250, stroke);
    case 'web-view': return (v.url === null || safeUrl(v.url)) && nullableId(v.updatedBy);
    case 'arcade': return isArcadeState(v);
    default: return false;
  }
}

export function readRoomPlayActivityResponse(value: unknown): RoomActivityResponse | null {
  if (!record(value) || !keys(value, ['session'])) return null;
  if (value.session === null) return { session: null };
  const s = value.session;
  if (!record(s) || !id(s.id) || !id(s.viewerId) || !ROOM_ACTIVITY_KINDS.includes(s.kind as never) ||
    !integer(s.revision, 0, Number.MAX_SAFE_INTEGER) || !id(s.hostId) ||
    !list(s.players, 8, p => record(p) && id(p.id) && text(p.name, 120)) ||
    !['lobby', 'active', 'finished'].includes(String(s.status)) ||
    !(s.status === 'lobby' ? s.state === null : stateValid(s.state))) return null;
  return value as RoomActivityResponse;
}
