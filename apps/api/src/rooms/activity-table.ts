import type { ActivityPiece, ActivityPoint, RoomActivityKind } from '../../../../packages/contracts/room-activities.js';

export type TableGame = {
  type: 'table'; pieces: ActivityPiece[]; turn: number; scores: Record<string, number>;
  goal?: ActivityPoint; obstacles?: { x: number; y: number; width: number; height: number }[];
  winnerId: string | null; ended: boolean; lastShot?: { from: ActivityPoint; to: ActivityPoint };
  throws: number[]; groups: (string | null)[]; rally: number;
};

const colors = ['#67b7ff', '#ffad68'];
const piece = (id: string, x: number, y: number, color: string, kind: string): ActivityPiece => ({ id, x, y, color, kind });
const distance = (a: ActivityPoint, b: ActivityPoint) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const validPoint = (p: ActivityPoint) => Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 600;

export function createTable(kind: RoomActivityKind, players: string[]): TableGame {
  const game: TableGame = { type: 'table', pieces: [], turn: 0, scores: Object.fromEntries(players.map((id) => [id, 0])),
    winnerId: null, ended: false, throws: players.map(() => 0), groups: players.map(() => null), rally: 0 };
  if (kind === 'pool') {
    game.pieces.push(piece('cue', 250, 300, '#ffffff', 'cue'));
    const palette = ['#f5c542','#3b82f6','#ef4444','#a855f7','#f97316','#22c55e','#991b1b','#18181b'];
    let ball = 1;
    for (let row = 0; row < 5; row++) for (let col = 0; col <= row; col++) {
      const number = ball++;
      const kind = number === 8 ? 'eight' : number < 8 ? 'solid' : 'stripe';
      game.pieces.push(piece(`ball-${number}`, 680 + row * 18, 300 + (col - row / 2) * 21, palette[(number - 1) % 8]!, kind));
    }
    // The eight ball belongs in the center of the rack.
    const eight = game.pieces.find((p) => p.id === 'ball-8')!, center = game.pieces.find((p) => p.id === 'ball-5')!;
    [eight.x, center.x] = [center.x, eight.x]; [eight.y, center.y] = [center.y, eight.y];
  } else if (kind === 'mini-golf') {
    game.goal = { x: 900, y: 300 };
    game.obstacles = [{ x: 440, y: 0, width: 65, height: 235 }, { x: 620, y: 365, width: 60, height: 235 }];
    game.pieces = players.map((id, i) => piece(id, 100, 260 + i * 30, colors[i % 2]!, 'golf-ball'));
  } else if (kind === 'table-tennis') {
    game.pieces = [piece('ball', 500, 300, '#ffffff', 'ball')];
    game.goal = { x: 500, y: 300 };
  } else {
    game.goal = { x: kind === 'lawn-bowls' ? 850 : 820, y: 300 };
    game.pieces = [piece('launch', 100, 300, colors[0]!, 'launch')];
    if (kind === 'cornhole') game.obstacles = [{ x: 680, y: 165, width: 230, height: 270 }];
  }
  return game;
}

type Moving = ActivityPiece & { vx: number; vy: number; pocketed?: boolean };
const pockets = [{x:12,y:12},{x:500,y:12},{x:988,y:12},{x:12,y:588},{x:500,y:588},{x:988,y:588}];

function simulatePool(pieces: ActivityPiece[], velocity: ActivityPoint): ActivityPiece[] {
  const balls: Moving[] = pieces.map((p) => ({ ...p, vx: p.id === 'cue' ? velocity.x : 0, vy: p.id === 'cue' ? velocity.y : 0 }));
  for (let step = 0; step < 550; step++) {
    let moving = false;
    for (const b of balls) {
      if (b.pocketed) continue;
      b.x += b.vx; b.y += b.vy; b.vx *= 0.987; b.vy *= 0.987;
      if (pockets.some((p) => distance(p, b) < 23)) { b.pocketed = true; continue; }
      if (b.x < 11 || b.x > 989) { b.x = clamp(b.x, 11, 989); b.vx *= -0.88; }
      if (b.y < 11 || b.y > 589) { b.y = clamp(b.y, 11, 589); b.vy *= -0.88; }
      if (Math.abs(b.vx) + Math.abs(b.vy) > 0.05) moving = true;
    }
    for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++) {
      const a = balls[i], b = balls[j];
      if (a!.pocketed || b!.pocketed) continue;
      const dx = b!.x - a!.x, dy = b!.y - a!.y, d = Math.hypot(dx, dy) || 0.01;
      if (d >= 20) continue;
      const nx = dx / d, ny = dy / d, overlap = (20 - d) / 2;
      a!.x -= nx * overlap; a!.y -= ny * overlap; b!.x += nx * overlap; b!.y += ny * overlap;
      const impulse = (a!.vx - b!.vx) * nx + (a!.vy - b!.vy) * ny;
      if (impulse > 0) { a!.vx -= impulse * nx; a!.vy -= impulse * ny; b!.vx += impulse * nx; b!.vy += impulse * ny; }
    }
    if (!moving) break;
  }
  return balls.filter((b) => !b.pocketed).map(({ id, x, y, color, kind }) => ({ id, x: Math.round(x), y: Math.round(y), color, kind }));
}

function velocity(from: ActivityPoint, to: ActivityPoint, power: number): ActivityPoint | null {
  const d = distance(from, to);
  if (d < 1) return null;
  return { x: (to.x - from.x) / d * power * 0.38, y: (to.y - from.y) / d * power * 0.38 };
}

export function shootTable(game: TableGame, kind: RoomActivityKind, players: string[], actor: string,
  from: ActivityPoint, to: ActivityPoint, power: number): TableGame | null {
  if (game.ended || players[game.turn] !== actor || !validPoint(from) || !validPoint(to) ||
    !Number.isFinite(power) || power < 1 || power > 100) return null;
  const v = velocity(from, to, power);
  if (!v) return null;
  const next: TableGame = { ...game, pieces: game.pieces.map((p) => ({ ...p })), scores: { ...game.scores },
    throws: [...game.throws], groups: [...game.groups], lastShot: { from, to } };
  if (kind === 'pool') {
    const cue = game.pieces.find((p) => p.id === 'cue');
    if (!cue || distance(cue, from) > 30) return null;
    next.pieces = simulatePool(game.pieces, v);
    const sunk = game.pieces.filter((p) => !next.pieces.some((q) => q.id === p.id));
    const scratch = sunk.some((p) => p.id === 'cue');
    const object = sunk.filter((p) => p.kind === 'solid' || p.kind === 'stripe');
    if (!next.groups.some(Boolean) && object.length && !scratch) {
      next.groups[game.turn] = object[0]!.kind;
      next.groups[(game.turn + 1) % players.length] = object[0]!.kind === 'solid' ? 'stripe' : 'solid';
    }
    if (sunk.some((p) => p.kind === 'eight')) {
      const group = next.groups[game.turn];
      const cleared = !!group && !next.pieces.some((p) => p.kind === group);
      next.ended = true; next.winnerId = cleared && !scratch ? actor : players[(game.turn + 1) % players.length] ?? null;
    }
    if (scratch) {
      let x = 250;
      while (next.pieces.some((p) => distance(p, {x, y:300}) < 24) && x < 600) x += 25;
      next.pieces.push(piece('cue', x, 300, '#ffffff', 'cue'));
    }
    next.scores[actor] = (next.scores[actor] ?? 0) + object.length;
    if (scratch || !object.some((p) => !next.groups[game.turn] || p.kind === next.groups[game.turn])) next.turn = (game.turn + 1) % players.length;
  } else if (kind === 'mini-golf') {
    const ball = next.pieces.find((p) => p.id === actor);
    if (!ball || distance(ball, from) > 30 || distance(ball, next.goal!) <= 20) return null;
    let vx = v.x, vy = v.y, x = ball.x, y = ball.y;
    for (let i = 0; i < 350 && Math.abs(vx) + Math.abs(vy) > 0.05; i++) {
      const oldX = x, oldY = y;
      x += vx; y += vy; vx *= 0.975; vy *= 0.975;
      if (x < 12 || x > 988) { x = clamp(x, 12, 988); vx *= -0.8; }
      if (y < 12 || y > 588) { y = clamp(y, 12, 588); vy *= -0.8; }
      if (next.obstacles?.some((o) => x > o.x - 10 && x < o.x + o.width + 10 && y > o.y - 10 && y < o.y + o.height + 10)) {
        x = oldX; y = oldY; vx *= -0.7; vy *= -0.7;
      }
      if (distance({x,y}, next.goal!) < 20) { x = next.goal!.x; y = next.goal!.y; break; }
    }
    ball.x = Math.round(x); ball.y = Math.round(y); next.scores[actor]!++;
    const unfinished = players.filter((id) => distance(next.pieces.find((p) => p.id === id)!, next.goal!) > 20);
    if (!unfinished.length || Object.values(next.scores).some((n) => n >= 20)) {
      next.ended = true;
      const best = Math.min(...Object.values(next.scores));
      const winners = players.filter((id) => next.scores[id] === best);
      next.winnerId = winners.length === 1 ? winners[0] ?? null : null;
    } else {
      do { next.turn = (next.turn + 1) % players.length; } while (!unfinished.includes(players[next.turn]!));
    }
  } else if (kind === 'table-tennis') {
    const ball = next.pieces[0];
    if (distance(ball!, from) > 40) return null;
    const opponent = (game.turn + 1) % players.length;
    const returned = (game.turn === 0 ? to.x > 500 : to.x < 500) && power >= 15;
    if (returned) {
      ball!.x = Math.round(to.x); ball!.y = Math.round(to.y); next.rally++;
      if (next.rally >= 6) { next.scores[actor]!++; next.rally = 0; ball!.x = 500; ball!.y = 300; }
    } else { next.scores[players[opponent]!]!++; next.rally = 0; ball!.x = 500; ball!.y = 300; }
    if (Object.values(next.scores).some((n) => n >= 11)) {
      next.ended = true; next.winnerId = players.find((id) => (next.scores[id] ?? 0) >= 11) ?? null;
    }
    next.turn = opponent;
  } else {
    const launch = next.pieces.find((p) => p.id === 'launch');
    if (!launch || distance(launch, from) > 30 || (next.throws[game.turn] ?? 4) >= 4) return null;
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const range = 9 * power;
    const x = clamp(launch.x + Math.cos(angle) * range, 20, 980), y = clamp(launch.y + Math.sin(angle) * range, 20, 580);
    const stone = piece(`${actor}:${next.throws[game.turn]}`, Math.round(x), Math.round(y), colors[game.turn % 2]!, 'stone');
    next.pieces = next.pieces.filter((p) => p.id !== 'launch');
    // A direct hit can displace an existing stone.
    for (const p of next.pieces) if (distance(p, stone) < 24) {
      p.x = Math.round(clamp(p.x + Math.cos(angle) * 35, 15, 985));
      p.y = Math.round(clamp(p.y + Math.sin(angle) * 35, 15, 585));
    }
    next.pieces.push(stone); next.throws[game.turn]!++;
    const remaining = next.throws.some((n) => n < 4);
    if (!remaining) {
      next.ended = true;
      for (const p of next.pieces) {
        const owner = players.find((id) => p.id.startsWith(`${id}:`));
        if (!owner) continue;
        const d = distance(p, next.goal!);
        next.scores[owner] = (next.scores[owner] ?? 0) + (kind === 'cornhole' ? (d < 35 ? 3 : p.x >= 680 && p.x <= 910 && p.y >= 165 && p.y <= 435 ? 1 : 0) :
          kind === 'shuffleboard' ? (p.x >= 900 ? 3 : p.x >= 800 ? 2 : p.x >= 700 ? 1 : 0) : Math.max(0, Math.round((500 - d) / 50)));
      }
      const best = Math.max(...Object.values(next.scores));
      const winners = players.filter((id) => next.scores[id] === best);
      next.winnerId = winners.length === 1 ? winners[0] ?? null : null;
    } else {
      do { next.turn = (next.turn + 1) % players.length; } while ((next.throws[next.turn] ?? 4) >= 4);
      next.pieces.push(piece('launch', 100, 300, colors[next.turn % 2]!, 'launch'));
    }
  }
  return next;
}
