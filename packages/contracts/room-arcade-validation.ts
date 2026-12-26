import type { ArcadeCommand, ArcadeDirection, ArcadeState } from './room-arcade';

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;
}

export function readArcadeCommand(value: unknown): ArcadeCommand | null {
  if (!record(value) || Object.keys(value).length !== 3 || value.type !== 'arcade-move' ||
    typeof value.fire !== 'boolean' || typeof value.direction !== 'string' ||
    !['left', 'right', 'forward', 'back'].includes(value.direction)) return null;
  return { type: 'arcade-move', direction: value.direction as ArcadeDirection, fire: value.fire };
}

export function isArcadeState(value: unknown): value is ArcadeState {
  if (!record(value) || value.type !== 'arcade' || (value.game !== 'kart' && value.game !== 'arena') ||
    value.width !== 13 || value.height !== 9 || !integer(value.round, 1, Number.MAX_SAFE_INTEGER) ||
    typeof value.lastAction !== 'string' || value.lastAction.length > 240 ||
    !Array.isArray(value.players) || value.players.length < 2 || value.players.length > 6 ||
    !Array.isArray(value.walls) || value.walls.length > 20 ||
    !Array.isArray(value.checkpoints) || value.checkpoints.length > 12) return false;
  const point = (p: unknown): p is Record<string, unknown> => record(p) && integer(p.x, 0, 12) && integer(p.y, 0, 8);
  if (!value.checkpoints.every(point) || !value.walls.every((wall: unknown) => point(wall) &&
    integer(wall.width, 1, 13) && integer(wall.height, 1, 9) &&
    Number(wall.x) + wall.width <= 13 && Number(wall.y) + wall.height <= 9)) return false;
  const ids = new Set<string>();
  for (const player of value.players) {
    if (!point(player) || typeof player.id !== 'string' || !player.id || player.id.length > 128 || ids.has(player.id) ||
      !integer(player.heading, 0, 3) || !integer(player.energy, 0, 5) || !integer(player.score, 0, 100)) return false;
    ids.add(player.id);
  }
  return (value.turnId === null || typeof value.turnId === 'string' && ids.has(value.turnId)) &&
    (value.winnerId === null || typeof value.winnerId === 'string' && ids.has(value.winnerId));
}
