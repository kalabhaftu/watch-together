import { randomInt } from 'node:crypto';
import type { ActivityStroke, RoomActivityKind, RoomActivityState } from '../../../../packages/contracts/room-activities.js';

export type SocialGame = {
  type: 'drawing' | 'word' | 'party' | 'piano' | 'whiteboard' | 'web-view';
  turn: number; round: number; scores: Record<string, number>; secret: string; guesses: string[];
  answers: { playerId: string; text: string }[]; strokes: { owner: string; stroke: ActivityStroke }[];
  options: string[]; submissions: Record<string, string>; phase: string; winnerId: string | null; ended: boolean;
  note: { pitch: number; playerId: string; at: number; sequence: number } | null;
  notes: { pitch: number; playerId: string; at: number; sequence: number }[]; url: string | null; updatedBy: string | null;
};
const words = ['lantern','planet','violin','waterfall','cactus','telescope','penguin','castle','compass','sandwich','rainbow','volcano','spaceship','library','umbrella'];
const prompts = ['robot','lighthouse','dragon','mountain','bicycle','cat','rocket','umbrella','penguin','castle','guitar','snowman'];
const partyPrompts = ['The room needs a mascot. What is it?', 'What belongs in a time capsule from today?', 'Name a surprising midnight snack.', 'What should the next space mission be called?'];
const partyOptions = [
  ['A tiny comet','A friendly octopus','A robot with a scarf','A very serious duck','A paper dragon','A glowing snail'],
  ['A receipt for the moon','A pocket radio','A handwritten joke','A map of imaginary streets','A pressed leaf','A spare umbrella'],
  ['Pickles on toast','A bowl of cereal','Spicy mango','Cheese and crackers','A cold pancake','Popcorn with lime'],
];
const colors = ['coral','mint','indigo','amber','violet'];
const swatches: Record<string, string> = { coral: '#ff7f50', mint: '#3eb489', indigo: '#4b0082', amber: '#ffbf00', violet: '#8f00ff' };
function choose(items: string[]) { return items[randomInt(items.length)]!; }
export function createSocial(kind: RoomActivityKind, players: string[]): SocialGame {
  const type = kind === 'draw-battle' ? 'drawing' : kind === 'word' ? 'word' :
    kind === 'whiteboard' ? 'whiteboard' : kind === 'piano' ? 'piano' : kind === 'web-view' ? 'web-view' : 'party';
  const secret = type === 'drawing' ? choose(prompts) : type === 'word' ? choose(words) :
    kind === 'retro-party' ? choose(colors) : partyPrompts[0]!;
  return { type, turn: 0, round: 1, scores: Object.fromEntries(players.map((id) => [id, 0])), secret, guesses: [], answers: [], strokes: [],
    options: kind === 'retro-party' ? [...colors] : [...partyOptions[0]!], submissions: {}, phase: 'submit', winnerId: null,
    ended: false, note: null, notes: [], url: null, updatedBy: null };
}
function finish(game: SocialGame, players: string[]) {
  game.ended = true;
  const max = Math.max(...players.map((id) => game.scores[id] ?? 0));
  const winners = players.filter((id) => game.scores[id] === max);
  game.winnerId = winners.length === 1 ? winners[0] ?? null : null;
}
function nextRound(game: SocialGame, players: string[], kind: RoomActivityKind) {
  if (game.round >= 5) { finish(game, players); return; }
  game.round++; game.turn = (game.turn + 1) % players.length;
  game.guesses = []; game.answers = []; game.strokes = []; game.submissions = {};
  game.phase = 'submit';
  game.secret = kind === 'draw-battle' ? choose(prompts.filter((p) => p !== game.secret)) :
    kind === 'word' ? choose(words.filter((p) => p !== game.secret)) :
    kind === 'retro-party' ? choose(colors) : partyPrompts[(game.round-1) % partyPrompts.length]!;
  if (kind === 'party-cards') game.options = [...partyOptions[(game.round-1) % partyOptions.length]!];
}
function validStroke(s: ActivityStroke): boolean {
  return s && typeof s.id === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(s.id) &&
    typeof s.color === 'string' && /^#[0-9a-f]{6}$/i.test(s.color) && Number.isFinite(s.width) && s.width >= 1 && s.width <= 24 &&
    Array.isArray(s.points) && s.points.length >= 1 && s.points.length <= 128 &&
    s.points.every((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 600);
}
function safeUrl(raw: string): string | null {
  try {
    if (typeof raw !== 'string' || raw.length > 2048) return null;
    const url = new URL(raw);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !url.hostname.includes('.') ||
      /^[\d.]+$/.test(url.hostname) || url.hostname.includes(':') || /\.(localhost|local|internal|test|invalid)$/i.test(url.hostname)) return null;
    return url.toString();
  } catch { return null; }
}
type SocialAction =
  | { type: 'stroke'; stroke: ActivityStroke } | { type: 'clear' | 'undo' }
  | { type: 'erase-strokes'; strokeIds: string[] }
  | { type: 'guess' | 'answer'; text: string } | { type: 'vote'; playerId: string }
  | { type: 'note'; pitch: number } | { type: 'navigate'; url: string };

export function playSocial(game: SocialGame, kind: RoomActivityKind, players: string[], host: string, actor: string, action: SocialAction): SocialGame | null {
  if (game.ended || !players.includes(actor)) return null;
  const next = structuredClone(game), turnId = players[game.turn];
  if ((kind === 'whiteboard' || kind === 'draw-battle') && action.type === 'stroke') {
    if (kind === 'draw-battle' && actor !== turnId || !validStroke(action.stroke) || next.strokes.length >= 250 ||
      next.strokes.some((s) => s.stroke.id === action.stroke.id)) return null;
    next.strokes.push({ owner: actor, stroke: action.stroke });
  } else if ((kind === 'whiteboard' || kind === 'draw-battle') && action.type === 'erase-strokes') {
    if (kind === 'draw-battle' && actor !== turnId || !Array.isArray(action.strokeIds) || action.strokeIds.length > 250) return null;
    const ids = new Set(action.strokeIds);
    next.strokes = next.strokes.filter(s => !ids.has(s.stroke.id) || (kind === 'draw-battle' && s.owner !== actor));
  } else if ((kind === 'whiteboard' || kind === 'draw-battle') && action.type === 'undo') {
    let i = next.strokes.length - 1;
    while (i >= 0 && next.strokes[i]!.owner !== actor) i--;
    if (i < 0) return null;
    next.strokes.splice(i, 1);
  } else if ((kind === 'whiteboard' || kind === 'draw-battle') && action.type === 'clear') {
    if (actor !== host && !(kind === 'draw-battle' && actor === turnId)) return null;
    next.strokes = [];
  } else if (kind === 'piano' && action.type === 'note') {
    if (!Number.isInteger(action.pitch) || action.pitch < 21 || action.pitch > 108) return null;
    next.note = { pitch: action.pitch, playerId: actor, at: Date.now(), sequence: (next.note?.sequence ?? 0) + 1 };
    next.notes = [...next.notes.slice(-31), next.note];
  } else if (kind === 'web-view' && action.type === 'navigate') {
    const url = safeUrl(action.url); if (!url) return null;
    next.url = url; next.updatedBy = actor;
  } else if (kind === 'draw-battle' && action.type === 'guess') {
    if (actor === turnId || typeof action.text !== 'string' || !action.text.trim() || action.text.length > 80) return null;
    const text = action.text.trim();
    if (text.toLowerCase() === next.secret.toLowerCase()) { next.scores[actor]!++; next.scores[turnId!]!++; nextRound(next, players, kind); }
    else { next.answers = [...next.answers.slice(-19), { playerId: actor, text }]; }
  } else if (kind === 'word' && (action.type === 'guess' || action.type === 'answer')) {
    if (actor !== turnId || typeof action.text !== 'string') return null;
    const text = action.text.trim().toLowerCase();
    if (action.type === 'guess') {
      if (!/^[a-z]$/.test(text) || next.guesses.includes(text)) return null;
      next.guesses.push(text);
      if ([...next.secret].every((c) => next.guesses.includes(c))) { next.scores[actor]!++; nextRound(next, players, kind); }
      else if (next.guesses.filter((c) => !next.secret.includes(c)).length >= 6) nextRound(next, players, kind);
      else next.turn = (next.turn + 1) % players.length;
    } else if (text === next.secret) { next.scores[actor]!++; nextRound(next, players, kind); }
    else return null;
  } else if (kind === 'retro-party' && action.type === 'answer') {
    if (typeof action.text !== 'string' || !colors.includes(action.text) || next.submissions[actor]) return null;
    next.submissions[actor] = action.text;
    if (action.text === next.secret) next.scores[actor]!++;
    if (players.every((id) => next.submissions[id])) nextRound(next, players, kind);
  } else if (kind === 'party-cards' && action.type === 'answer') {
    if (next.phase !== 'submit' || typeof action.text !== 'string' || !next.options.includes(action.text) || next.submissions[actor]) return null;
    next.submissions[actor] = action.text;
    if (players.every((id) => next.submissions[id])) next.phase = 'vote';
  } else if (kind === 'party-cards' && action.type === 'vote') {
    if (next.phase !== 'vote' || !players.includes(action.playerId) || action.playerId === actor || next.answers.some((a) => a.playerId === actor)) return null;
    next.answers.push({ playerId: actor, text: action.playerId });
    if (next.answers.length === players.length) {
      for (const vote of next.answers) next.scores[vote.text]!++;
      nextRound(next, players, kind);
    }
  } else return null;
  return next;
}
export function socialView(game: SocialGame, kind: RoomActivityKind, players: string[], viewer: string): RoomActivityState {
  const turnId = players[game.turn] ?? null, strokes = game.strokes.map((s) => s.stroke);
  if (game.type === 'whiteboard') return { type: 'whiteboard', strokes };
  if (game.type === 'piano') return { type: 'piano', note: game.note, notes: game.notes };
  if (game.type === 'web-view') return { type: 'web-view', url: game.url, updatedBy: game.updatedBy };
  if (game.type === 'drawing') return { type: 'drawing', strokes, turnId, prompt: viewer === turnId ? game.secret : null,
    round: game.round, scores: game.scores, guesses: game.answers, winnerId: game.winnerId };
  if (game.type === 'word') return { type: 'word', turnId,
    pattern: [...game.secret].map((c) => game.guesses.includes(c) ? c : '_').join(''), guesses: game.guesses,
    remaining: 6 - game.guesses.filter((c) => !game.secret.includes(c)).length, round: game.round, winnerId: game.winnerId };
  return { type: 'party', turnId, prompt: kind === 'retro-party' ? 'Choose the color shown' : partyPrompts[(game.round-1) % partyPrompts.length]!,
    ...(kind === 'retro-party' ? { swatch: swatches[game.secret] } : {}),
    options: game.options, submissions: game.phase === 'vote' ? game.submissions : game.submissions[viewer] ? { [viewer]: game.submissions[viewer] } : {},
    scores: game.scores, round: game.round, phase: game.phase, winnerId: game.winnerId };
}
