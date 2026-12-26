import { useState } from 'react';
import type { ArcadeCommand, ArcadeDirection, ArcadeState } from '../../../packages/contracts/room-arcade';
import type { ActivityPlayer } from '../../../packages/contracts/room-activities';

export function DesktopRoomArcade({ state, players, accountId, busy, onMove }: {
  state: ArcadeState; players: ActivityPlayer[]; accountId: string; busy: boolean;
  onMove(command: ArcadeCommand): void;
}) {
  const [fire, setFire] = useState(false);
  const canMove = !busy && state.turnId === accountId && !state.winnerId;
  const turnName = players.find((player) => player.id === state.turnId)?.name ?? 'Waiting';
  const colors = ['#59a9ff', '#fa8163', '#d4a7ff', '#65d9ab', '#eac85c', '#f584bc'];
  function move(direction: ArcadeDirection) { onMove({ type: 'arcade-move', direction, fire }); }
  return <section className="desktop-arcade" aria-label={state.game === 'kart' ? 'Cosmic Kart board' : 'Blast Arena board'}>
    <p role="status">{state.winnerId ? 'Game finished' : `Round ${state.round} · ${turnName}’s turn`}</p>
    <svg className="desktop-arcade-board" viewBox="0 0 520 360" role="img" aria-label="Game board with player positions">
      <defs><pattern id="desktop-arcade-grid" width="40" height="40" patternUnits="userSpaceOnUse">
        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#526174" strokeWidth="1" />
      </pattern></defs>
      <rect width="520" height="360" fill="#182638" />
      <rect width="520" height="360" fill="url(#desktop-arcade-grid)" />
      {state.walls.map((wall, index) => <rect key={index} x={wall.x * 40 + 1} y={wall.y * 40 + 1}
        width={wall.width * 40 - 2} height={wall.height * 40 - 2} rx="5" fill="#59677c" />)}
      {state.checkpoints.map((point, index) => <g key={index}>
        <circle cx={point.x * 40 + 20} cy={point.y * 40 + 20} r="12" fill="#e5bd57" />
        <text x={point.x * 40 + 20} y={point.y * 40 + 25} textAnchor="middle" fontSize="14" fill="#172131">{index + 1}</text>
      </g>)}
      {state.players.map((player, index) => <g key={player.id}
        transform={`translate(${player.x * 40 + 20} ${player.y * 40 + 20}) rotate(${player.heading * 90})`}
        opacity={player.energy > 0 ? 1 : .35}>
        <circle r="16" fill={colors[index % colors.length]} stroke={player.id === state.turnId ? '#fff' : '#172131'} strokeWidth="2" />
        <path d="M -8 -8 L 11 0 -8 8 Z" fill="#152033" />
      </g>)}
    </svg>
    <ul className="desktop-arcade-players">{state.players.map((player, index) => <li key={player.id}>
      <span style={{ background: colors[index % colors.length] }} aria-hidden="true" />
      {players.find((person) => person.id === player.id)?.name ?? 'Player'} · {player.score} points · {player.energy} energy
    </li>)}</ul>
    <p>{state.lastAction}</p>
    <div className="desktop-play-actions">
      {(['left', 'forward', 'right', 'back'] as const).map((direction) =>
        <button key={direction} type="button" disabled={!canMove} onClick={() => move(direction)}>{direction}</button>)}
      <label><input type="checkbox" checked={fire} disabled={!canMove} onChange={(event) => setFire(event.currentTarget.checked)} />
        {state.game === 'kart' ? 'Boost' : 'Fire'}</label>
    </div>
  </section>;
}
