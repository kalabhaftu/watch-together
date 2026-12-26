import { randomInt } from 'node:crypto';
import type { ActivityCard, RoomActivityKind, RoomActivityState } from '../../../../packages/contracts/room-activities.js';

type CardView = Extract<RoomActivityState, { type: 'cards' }>;
export type CardGame = {
  type: 'cards'; deck: ActivityCard[]; hands: Record<string, ActivityCard[]>; discard: ActivityCard[];
  turn: number; direction: 1 | -1; community: ActivityCard[]; chips: Record<string, number>;
  bets: Record<string, number>; folded: string[]; acted: string[]; pot: number; currentBet: number;
  phase: string; winnerId: string | null; ended: boolean;
};
const colors = ['red', 'yellow', 'green', 'blue'];
function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) { const j = randomInt(i + 1); [items[i], items[j]] = [items[j]!, items[i]!]; }
  return items;
}
function colorDeck(): ActivityCard[] {
  const cards: ActivityCard[] = [];
  const add = (color: string, value: string) => cards.push({ id: `c${cards.length}`, color, value });
  for (const color of colors) {
    add(color, '0');
    for (let copy = 0; copy < 2; copy++) for (const value of ['1','2','3','4','5','6','7','8','9','skip','reverse','draw-two']) add(color, value);
  }
  for (let i = 0; i < 8; i++) add('wild', i < 4 ? 'wild' : 'wild-draw');
  return shuffle(cards);
}
function pokerDeck(): ActivityCard[] {
  return shuffle(['clubs','diamonds','hearts','spades'].flatMap((suit) =>
    ['2','3','4','5','6','7','8','9','10','J','Q','K','A'].map((value) => ({ id: `${suit}-${value}`, suit, value }))));
}
export function createCards(kind: RoomActivityKind, players: string[]): CardGame {
  const poker = kind === 'holdem';
  const game: CardGame = { type: 'cards', deck: poker ? pokerDeck() : colorDeck(), hands: {}, discard: [], turn: 0, direction: 1,
    community: [], chips: Object.fromEntries(players.map((id) => [id, poker ? 1000 : 0])),
    bets: Object.fromEntries(players.map((id) => [id, 0])), folded: [], acted: [], pot: 0, currentBet: 0,
    phase: poker ? 'preflop' : 'playing', winnerId: null, ended: false };
  for (const id of players) game.hands[id] = Array.from({ length: poker ? 2 : 7 }, () => game.deck.pop()!);
  if (poker) {
    for (const [i, amount] of [[0,5],[1,10]] as const) {
      game.chips[players[i]!] = game.chips[players[i]!]! - amount; game.bets[players[i]!] = amount; game.pot += amount;
    }
    game.currentBet = 10; game.turn = players.length === 2 ? 0 : 2;
  } else {
    let first = game.deck.pop()!;
    while (first.color === 'wild') { game.deck.unshift(first); first = game.deck.pop()!; }
    game.discard.push(first);
  }
  return game;
}
function nextIndex(game: CardGame, players: string[], steps = 1): number {
  return (game.turn + game.direction * steps + players.length * 3) % players.length;
}
function draw(game: CardGame): ActivityCard | null {
  if (!game.deck.length && game.discard.length > 1) {
    const top = game.discard.pop()!;
    game.deck = shuffle(game.discard.map((c) => c.id.startsWith('c') ? { ...c, color: c.value.startsWith('wild') ? 'wild' : c.color } : c));
    game.discard = [top];
  }
  return game.deck.pop() ?? null;
}
export function playColorCard(game: CardGame, players: string[], actor: string, cardId: string | null, color?: string): CardGame | null {
  if (game.ended || players[game.turn] !== actor) return null;
  const next = structuredClone(game), hand = next.hands[actor], top = next.discard.at(-1)!;
  if (cardId === null) {
    const card = draw(next); if (!card) return null;
    hand!.push(card); next.turn = nextIndex(next, players); return next;
  }
  const index = hand!.findIndex((c) => c.id === cardId), card = hand![index];
  if (!card || (card.color !== 'wild' && card.color !== top.color && card.value !== top.value) ||
    (card.color === 'wild' && (!color || !colors.includes(color)))) return null;
  hand!.splice(index, 1);
  const played = { ...card, ...(card.color === 'wild' ? { color } : {}) };
  next.discard.push(played);
  if (!hand!.length) { next.winnerId = actor; next.ended = true; return next; }
  let steps = 1;
  if (card.value === 'reverse') { next.direction = next.direction === 1 ? -1 : 1; if (players.length === 2) steps = 2; }
  if (card.value === 'skip' || card.value === 'draw-two' || card.value === 'wild-draw') steps = 2;
  if (card.value === 'draw-two' || card.value === 'wild-draw') {
    const recipient = players[nextIndex(next, players)];
    for (let i = 0; i < (card.value === 'draw-two' ? 2 : 4); i++) { const c = draw(next); if (c) next.hands[recipient!]!.push(c); }
  }
  next.turn = nextIndex(next, players, steps);
  return next;
}

const rank = (value: string) => ({ J: 11, Q: 12, K: 13, A: 14 }[value] ?? Number(value));
function fiveRank(cards: ActivityCard[]): number[] {
  const values = cards.map((c) => rank(c.value)).sort((a,b) => b-a);
  const counts = new Map<number, number>();
  for (const n of values) counts.set(n, (counts.get(n) ?? 0) + 1);
  const groups = [...counts].sort((a,b) => b[1]-a[1] || b[0]-a[0]);
  const flush = cards.every((c) => c.suit === cards[0]!.suit);
  const unique = [...counts.keys()].sort((a,b) => b-a);
  const straight = unique.length === 5 && unique[0]!-unique[4]! === 4 ? unique[0]! :
    unique.join(',') === '14,5,4,3,2' ? 5 : 0;
  if (flush && straight) return [8,straight];
  if (groups[0]![1] === 4) return [7,...groups.map((g) => g[0])];
  if (groups[0]![1] === 3 && groups[1]![1] === 2) return [6,...groups.map((g) => g[0])];
  if (flush) return [5,...values];
  if (straight) return [4,straight];
  if (groups[0]![1] === 3) return [3,...groups.map((g) => g[0])];
  if (groups[0]![1] === 2 && groups[1]![1] === 2) return [2,...groups.map((g) => g[0])];
  if (groups[0]![1] === 2) return [1,...groups.map((g) => g[0])];
  return [0,...values];
}
function compare(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length,b.length); i++) if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0)-(b[i] ?? 0);
  return 0;
}
function bestHand(cards: ActivityCard[]): number[] {
  let best = [0];
  for (let a=0;a<cards.length;a++) for (let b=a+1;b<cards.length;b++) for (let c=b+1;c<cards.length;c++)
    for (let d=c+1;d<cards.length;d++) for (let e=d+1;e<cards.length;e++) {
      const value = fiveRank([cards[a]!,cards[b]!,cards[c]!,cards[d]!,cards[e]!]);
      if (compare(value,best)>0) best=value;
    }
  return best;
}
function finishPoker(game: CardGame, players: string[]) {
  const active = players.filter((id) => !game.folded.includes(id));
  const ranked = active.map((id) => ({ id, rank: bestHand([...game.hands[id]!,...game.community]) }));
  let winners = [ranked[0]];
  for (const player of ranked.slice(1)) {
    const c = compare(player.rank,winners[0]!.rank);
    if (c > 0) winners = [player]; else if (c === 0) winners.push(player);
  }
  winners.forEach((p,i) => { game.chips[p!.id] = game.chips[p!.id]! + Math.floor(game.pot/winners.length) + (i < game.pot % winners.length ? 1 : 0); });
  game.winnerId = winners.length === 1 ? winners[0]!.id : null; game.ended = true; game.phase = 'showdown';
}
function nextActive(game: CardGame, players: string[], from: number): number {
  let i = from;
  do { i = (i+1)%players.length; } while (game.folded.includes(players[i]!));
  return i;
}
export function playPoker(game: CardGame, players: string[], actor: string, action: 'fold'|'check'|'call'|'raise', amount = 0): CardGame | null {
  if (game.ended || players[game.turn] !== actor || game.folded.includes(actor)) return null;
  const next = structuredClone(game), owed = next.currentBet - next.bets[actor]!;
  if (action === 'fold') next.folded.push(actor);
  else if (action === 'check' && owed !== 0) return null;
  else if (action === 'call' || action === 'raise') {
    let paid = owed;
    if (action === 'raise') {
      if (!Number.isInteger(amount) || amount < next.currentBet + 10 || amount > 1000) return null;
      // Keep a positive stack for every active player, so this game has no side pots.
      if (players.some((id) => !next.folded.includes(id) && next.bets[id]! + next.chips[id]! <= amount)) return null;
      paid = amount - next.bets[actor]!; next.currentBet = amount; next.acted = [];
    }
    if (paid > next.chips[actor]!) return null;
    next.chips[actor] = next.chips[actor]! - paid; next.bets[actor] = next.bets[actor]! + paid; next.pot += paid;
  }
  if (!next.acted.includes(actor)) next.acted.push(actor);
  const active = players.filter((id) => !next.folded.includes(id));
  if (active.length === 1) {
    next.chips[active[0]!] = next.chips[active[0]!]! + next.pot; next.winnerId = active[0] ?? null; next.ended = true; next.phase = 'folded'; return next;
  }
  if (active.every((id) => next.acted.includes(id) && next.bets[id] === next.currentBet)) {
    if (next.phase === 'river') { finishPoker(next, players); return next; }
    const phase = next.phase === 'preflop' ? 'flop' : next.phase === 'flop' ? 'turn' : 'river';
    next.phase = phase; next.deck.pop();
    for (let i=0;i<(phase === 'flop' ? 3 : 1);i++) next.community.push(next.deck.pop()!);
    next.currentBet = 0; next.acted = []; next.bets = Object.fromEntries(players.map((id) => [id,0]));
    next.turn = nextActive(next, players, 0); return next;
  }
  next.turn = nextActive(next, players, game.turn); return next;
}
export function cardView(game: CardGame, players: string[], viewer: string): CardView {
  return { type: 'cards', turnId: game.ended ? null : players[game.turn] ?? null, hand: game.hands[viewer] ?? [],
    handCounts: Object.fromEntries(players.map((id) => [id, game.hands[id]!.length])), discard: game.discard.at(-1) ?? null,
    deckCount: game.deck.length, community: game.community, pot: game.pot, chips: game.chips, currentBet: game.currentBet,
    toCall: Math.max(0, game.currentBet - (game.bets[viewer] ?? 0)),
    phase: game.phase, winnerId: game.winnerId,
    ...(game.phase === 'showdown' ? { revealedHands: Object.fromEntries(players.filter((id) => !game.folded.includes(id)).map((id) => [id, game.hands[id] ?? []])) } : {}) };
}
