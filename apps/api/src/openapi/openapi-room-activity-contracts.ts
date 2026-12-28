import { ROOM_ACTIVITY_KINDS } from '../../../../packages/contracts/room-activities.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

const object = (properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema =>
  ({ type: 'object', properties, required, additionalProperties: false });
const string = (maxLength: number): ApiSchema => ({ type: 'string', minLength: 1, maxLength });
const literal = (...values: string[]): ApiSchema => ({ type: 'string', enum: values });
const integer = (minimum: number, maximum: number): ApiSchema => ({ type: 'integer', minimum, maximum });
const number = (minimum: number, maximum: number): ApiSchema => ({ type: 'number', minimum, maximum });
const array = (items: ApiSchema, maxItems: number): ApiSchema => ({ type: 'array', items, maxItems });
const nullable = (schema: ApiSchema): ApiSchema => ({ ...schema, nullable: true });
const id = { type: 'string', minLength: 1, maxLength: 128, pattern: '^[a-zA-Z0-9_-]+$' };
const color = { type: 'string', pattern: '^#[0-9a-fA-F]{6}$' };
const revision = integer(0, Number.MAX_SAFE_INTEGER);
const boolean = { type: 'boolean' };
const point = object({ x: number(0, 1000), y: number(0, 600) });
const stroke = object({ id, color, width: number(1, 24), points: { ...array(point, 128), minItems: 1 } });
const scoreMap = { type: 'object', maxProperties: 8, additionalProperties: integer(0, 1000000) };
const textMap = { type: 'object', maxProperties: 8, additionalProperties: string(100) };
const card = object({ id, value: string(20), suit: string(20), color: string(20) }, ['id', 'value']);
const note = object({ pitch: integer(21, 108), playerId: id, at: number(0, Number.MAX_SAFE_INTEGER), sequence: integer(1, Number.MAX_SAFE_INTEGER) });
const state = (type: string, properties: Record<string, ApiSchema>, optional: string[] = []): ApiSchema =>
  object({ type: literal(type), ...properties }, ['type', ...Object.keys(properties).filter((key) => !optional.includes(key))]);
const arcade = state('arcade', {
  game: literal('kart', 'arena'), width: { type: 'integer', enum: [13] }, height: { type: 'integer', enum: [9] },
  walls: array(object({ x: integer(0, 12), y: integer(0, 8), width: integer(1, 13), height: integer(1, 9) }), 20),
  checkpoints: array(object({ x: integer(0, 12), y: integer(0, 8) }), 12),
  players: { ...array(object({ id, x: integer(0, 12), y: integer(0, 8), heading: integer(0, 3), energy: integer(0, 5), score: integer(0, 100) }), 6), minItems: 2 },
  turnId: nullable(id), round: integer(1, Number.MAX_SAFE_INTEGER), winnerId: nullable(id), lastAction: { type: 'string', maxLength: 240 },
});
const activityState: ApiSchema = { type: 'object', nullable: true, oneOf: [
  { type: 'object', nullable: true, enum: [null] },
  arcade,
  state('chess', { board: { ...array({ type: 'string', pattern: '^[KQRBNPkqrbnp.]?$' }, 64), minItems: 64 }, turnId: nullable(id),
    castling: { type: 'string', pattern: '^[KQkq-]{0,4}$' }, enPassant: nullable(integer(0, 63)), winnerId: nullable(id), check: boolean }),
  state('table', { width: { type: 'integer', enum: [1000] }, height: { type: 'integer', enum: [600] },
    pieces: array(object({ id: string(160), x: number(0, 1000), y: number(0, 600), color, kind: string(32) }), 64),
    turnId: nullable(id), scores: scoreMap, goal: point, obstacles: array(object({ x: number(0, 1000), y: number(0, 600), width: number(1, 1000), height: number(1, 600) }), 32),
    winnerId: nullable(id), lastShot: object({ from: point, to: point }),
  }, ['goal', 'obstacles', 'lastShot']),
  state('cards', { turnId: nullable(id), hand: array(card, 100), handCounts: scoreMap, discard: nullable(card), deckCount: integer(0, 1000000),
    community: array(card, 5), pot: integer(0, 1000000), chips: scoreMap, currentBet: integer(0, 1000000), toCall: integer(0, 1000000),
    phase: string(32), winnerId: nullable(id), revealedHands: { type: 'object', maxProperties: 8, additionalProperties: array(card, 100) },
  }, ['revealedHands']),
  state('drawing', { strokes: array(stroke, 250), turnId: nullable(id), prompt: nullable(string(100)), round: integer(0, 1000000),
    scores: scoreMap, guesses: array(object({ playerId: id, text: string(80) }), 20), winnerId: nullable(id) }),
  state('word', { turnId: nullable(id), pattern: string(100), guesses: array({ type: 'string', pattern: '^[a-z]$' }, 26),
    remaining: integer(0, 1000000), round: integer(0, 1000000), winnerId: nullable(id) }),
  state('party', { turnId: nullable(id), prompt: string(200), swatch: color, options: array(string(100), 32), submissions: textMap,
    scores: scoreMap, round: integer(0, 1000000), phase: string(32), winnerId: nullable(id) }, ['swatch']),
  state('piano', { note: nullable(note), notes: array(note, 32) }),
  state('whiteboard', { strokes: array(stroke, 250) }),
  state('web-view', { url: nullable({ type: 'string', format: 'uri', maxLength: 2048 }), updatedBy: nullable(id) }),
] };
const session = object({ id, kind: { type: 'string', enum: [...ROOM_ACTIVITY_KINDS] }, revision, hostId: id, viewerId: id,
  players: array(object({ id, name: string(120) }), 8), status: literal('lobby', 'active', 'finished'), state: activityState });
const response = object({ session: nullable(session) });
const command = (type: ApiSchema, extra: Record<string, ApiSchema> = {}, required = Object.keys(extra)): ApiSchema =>
  object({ type, ...extra }, ['type', ...required]);
const commands: ApiSchema = { oneOf: [
  command(literal('join', 'leave', 'start', 'end', 'reset', 'draw-card', 'fold', 'check', 'call', 'clear', 'undo')),
  command(literal('chess-move'), { from: integer(0, 63), to: integer(0, 63), promotion: literal('q', 'r', 'b', 'n') }, ['from', 'to']),
  command(literal('shot'), { from: point, to: point, power: number(1, 100) }),
  command(literal('card'), { cardId: id, color: literal('red', 'blue', 'green', 'yellow') }, ['cardId']),
  command(literal('raise'), { amount: integer(1, 10000) }),
  command(literal('stroke'), { stroke }),
  command(literal('erase-strokes'), { strokeIds: { ...array(id, 250), minItems: 1 } }),
  command(literal('guess', 'answer'), { text: string(80) }),
  command(literal('vote'), { playerId: id }),
  command(literal('note'), { pitch: integer(21, 108) }),
  command(literal('navigate'), { url: { type: 'string', format: 'uri', maxLength: 2048, description: 'Public HTTPS URL without credentials or a custom port.' } }),
  command(literal('arcade-move'), { direction: literal('left', 'right', 'forward', 'back'), fire: boolean }),
] };

export const roomActivityContracts: Record<string, OperationContract> = {
  'RoomPlayActivitiesController.current': { response },
  'RoomPlayActivitiesController.create': {
    body: object({ kind: { type: 'string', enum: [...ROOM_ACTIVITY_KINDS] } }), response,
    description: 'Creates a room activity. Competitive activities can begin in a lobby; shared tools may start immediately.',
  },
  'RoomPlayActivitiesController.command': {
    body: object({ expectedRevision: revision, command: commands }), response,
    description: 'Applies a revision-checked command. The command must be available for the activity and caller.',
  },
};
