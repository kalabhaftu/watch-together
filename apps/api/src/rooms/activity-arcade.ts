import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import type { ArcadeCommand, ArcadeGame, ArcadePlayer, ArcadePoint, ArcadeState, ArcadeWall } from '../../../../packages/contracts/room-arcade.js';

const WIDTH = 13;
const HEIGHT = 9;
const VECTORS = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
const KART_WALLS: ArcadeWall[] = [{ x: 4, y: 2, width: 5, height: 5 }];
const ARENA_WALLS: ArcadeWall[] = [
  { x: 3, y: 2, width: 1, height: 3 }, { x: 9, y: 4, width: 1, height: 3 },
  { x: 6, y: 3, width: 1, height: 3 },
];
const CHECKPOINTS: ArcadePoint[] = [{ x: 11, y: 1 }, { x: 11, y: 7 }, { x: 1, y: 7 }, { x: 1, y: 1 }];
const KART_STARTS: ArcadePoint[] = [{ x: 2, y: 1 }, { x: 1, y: 2 }, { x: 1, y: 3 }, { x: 1, y: 4 }, { x: 1, y: 5 }, { x: 1, y: 6 }];
const ARENA_STARTS: (ArcadePoint & { heading: number })[] = [
  { x: 1, y: 1, heading: 0 }, { x: 11, y: 7, heading: 2 }, { x: 11, y: 1, heading: 2 },
  { x: 1, y: 7, heading: 0 }, { x: 6, y: 1, heading: 1 }, { x: 6, y: 7, heading: 3 },
];

export function createArcadeState(game: ArcadeGame, playerIds: string[]): ArcadeState {
  if (playerIds.length < 2 || playerIds.length > 6 || new Set(playerIds).size !== playerIds.length) {
    throw new BadRequestException('Arcade games require two to six distinct players.');
  }
  const players = playerIds.map((id, index): ArcadePlayer => {
    const start = game === 'kart' ? { ...KART_STARTS[index]!, heading: 0 } : ARENA_STARTS[index]!;
    return { id, ...start, energy: game === 'kart' ? 3 : 5, score: 0 };
  });
  return {
    type: 'arcade', game, width: WIDTH, height: HEIGHT,
    walls: (game === 'kart' ? KART_WALLS : ARENA_WALLS).map((wall) => ({ ...wall })),
    checkpoints: game === 'kart' ? CHECKPOINTS.map((point) => ({ ...point })) : [],
    players, turnId: playerIds[0]!, round: 1, winnerId: null,
    lastAction: game === 'kart' ? 'Race started. Follow the checkpoints in order.' : 'Arena started. Aim and fire at opponents.',
  };
}

function blocked(state: ArcadeState, point: ArcadePoint, exceptId?: string): boolean {
  return point.x < 0 || point.x >= state.width || point.y < 0 || point.y >= state.height ||
    state.walls.some((wall) => point.x >= wall.x && point.x < wall.x + wall.width &&
      point.y >= wall.y && point.y < wall.y + wall.height) ||
    state.players.some((player) => player.id !== exceptId && (state.game === 'kart' || player.energy > 0) &&
      player.x === point.x && player.y === point.y);
}

export function applyArcadeCommand(state: ArcadeState, playerId: string, command: ArcadeCommand): ArcadeState {
  if (state.winnerId || !state.turnId) throw new ConflictException('This game has finished.');
  if (state.turnId !== playerId) throw new ForbiddenException('Wait for your turn.');
  const next: ArcadeState = { ...state, players: state.players.map((player) => ({ ...player })) };
  const index = next.players.findIndex((player) => player.id === playerId);
  const player = next.players[index];
  if (!player || (state.game === 'arena' && player.energy <= 0)) throw new ConflictException('This player is out of the game.');
  if (command.fire && player.energy < (state.game === 'arena' ? 2 : 1)) {
    throw new BadRequestException('Not enough energy. Move without firing to recover.');
  }
  if (command.direction === 'left') player.heading = (player.heading + 3) % 4;
  if (command.direction === 'right') player.heading = (player.heading + 1) % 4;
  const vector = VECTORS[(player.heading + (command.direction === 'back' ? 2 : 0)) % 4]!;
  let moved = 0;
  const steps = state.game === 'kart' && command.fire ? 2 : 1;
  if (command.fire) player.energy -= 1;
  else if (state.game === 'kart') player.energy = Math.min(3, player.energy + 1);
  for (let step = 0; step < steps; step++) {
    const target = { x: player.x + vector.x, y: player.y + vector.y };
    if (blocked(next, target, playerId)) break;
    player.x = target.x;
    player.y = target.y;
    moved++;
    if (state.game === 'kart') {
      const checkpoint = next.checkpoints[player.score % next.checkpoints.length];
      if (checkpoint && checkpoint.x === player.x && checkpoint.y === player.y) player.score++;
      if (player.score >= next.checkpoints.length * 2) break;
    }
  }
  next.lastAction = `Player ${index + 1} moved ${moved} square${moved === 1 ? '' : 's'}.`;
  if (state.game === 'arena' && command.fire) {
    let hit = false;
    for (let distance = 1; distance <= 3; distance++) {
      const target = { x: player.x + vector.x * distance, y: player.y + vector.y * distance };
      if (target.x < 0 || target.x >= WIDTH || target.y < 0 || target.y >= HEIGHT ||
        next.walls.some((wall) => target.x >= wall.x && target.x < wall.x + wall.width &&
          target.y >= wall.y && target.y < wall.y + wall.height)) break;
      const opponentIndex = next.players.findIndex((other) => other.id !== playerId && other.energy > 0 &&
        other.x === target.x && other.y === target.y);
      const opponent = next.players[opponentIndex];
      if (!opponent) continue;
      opponent.energy = Math.max(0, opponent.energy - 2);
      player.score += opponent.energy === 0 ? 3 : 1;
      next.lastAction += ` Hit player ${opponentIndex + 1}${opponent.energy === 0 ? ' and eliminated them' : ''}.`;
      hit = true;
      break;
    }
    if (!hit) next.lastAction += ' Shot missed.';
  } else if (state.game === 'arena') {
    player.energy = Math.min(5, player.energy + 1);
  }
  const alive = next.players.filter((other) => other.energy > 0);
  if ((state.game === 'kart' && player.score >= next.checkpoints.length * 2) ||
    (state.game === 'arena' && (player.score >= 5 || alive.length === 1))) {
    next.winnerId = playerId;
    next.turnId = null;
    next.lastAction += ` Player ${index + 1} wins.`;
    return next;
  }
  for (let step = 1; step <= next.players.length; step++) {
    const candidateIndex = (index + step) % next.players.length;
    if (candidateIndex === 0) next.round++;
    const candidate = next.players[candidateIndex]!;
    if (state.game === 'kart' || candidate.energy > 0) {
      next.turnId = candidate.id;
      break;
    }
  }
  return next;
}
