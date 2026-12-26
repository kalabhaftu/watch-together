export type ArcadeGame = 'kart' | 'arena';
export type ArcadeDirection = 'left' | 'right' | 'forward' | 'back';
export type ArcadeCommand = { type: 'arcade-move'; direction: ArcadeDirection; fire: boolean };
export type ArcadePoint = { x: number; y: number };
export type ArcadeWall = ArcadePoint & { width: number; height: number };
export type ArcadePlayer = ArcadePoint & {
  id: string;
  heading: number;
  energy: number;
  score: number;
};
export type ArcadeState = {
  type: 'arcade';
  game: ArcadeGame;
  width: number;
  height: number;
  walls: ArcadeWall[];
  checkpoints: ArcadePoint[];
  players: ArcadePlayer[];
  turnId: string | null;
  round: number;
  winnerId: string | null;
  lastAction: string;
};
