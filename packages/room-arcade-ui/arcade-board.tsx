'use client';

import { useState, type CSSProperties } from 'react';
import type { ArcadeCommand, ArcadeDirection, ArcadeState } from '../contracts/room-arcade';
import styles from './arcade-board.module.css';

const COLORS = ['#58c7ff', '#ffb454', '#dc87ff', '#6fe1a1', '#ff7194', '#e8dd70'];
const CELL = 50;
const panel: CSSProperties = { display: 'grid', gap: 12, minWidth: 0 };
const controls: CSSProperties = { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' };

export function ArcadeBoard({ state, playerId, disabled = false, names, onCommand }: {
  state: ArcadeState;
  playerId: string;
  disabled?: boolean;
  names?: Record<string, string>;
  onCommand(command: ArcadeCommand): void;
}) {
  const [fire, setFire] = useState(false);
  const me = state.players.find((player) => player.id === playerId);
  const canMove = !disabled && state.turnId === playerId && !state.winnerId &&
    Boolean(me && (state.game === 'kart' || me.energy > 0));
  const canFire = Boolean(me && me.energy >= (state.game === 'arena' ? 2 : 1));
  const name = (id: string) => names?.[id] ?? `Player ${state.players.findIndex((player) => player.id === id) + 1}`;
  const send = (direction: ArcadeDirection) => {
    if (canMove) onCommand({ type: 'arcade-move', direction, fire: fire && canFire });
  };
  const directions: [ArcadeDirection, string][] = [
    ['left', 'Turn left'], ['forward', 'Forward'], ['right', 'Turn right'], ['back', 'Reverse'],
  ];
  const checkpointPath = state.checkpoints.map((p) => `${(p.x + .5) * CELL},${(p.y + .5) * CELL}`).join(' ');
  return (
    <section style={panel} aria-label={state.game === 'kart' ? 'Cosmic Kart' : 'Blast Arena'}>
      <div style={controls}>
        <strong>{state.game === 'kart' ? 'Cosmic Kart' : 'Blast Arena'}</strong>
        <span>Round {state.round}</span>
        <span role="status" aria-live="polite">
          {state.winnerId ? `${name(state.winnerId)} wins` : state.turnId ? `Turn: ${name(state.turnId)}` : 'Game paused'}
        </span>
      </div>
      <div tabIndex={canMove ? 0 : -1} aria-label="Game controls. Use arrow keys to move or turn."
        onKeyDown={event => {
          if (event.target !== event.currentTarget || !canMove || event.altKey || event.ctrlKey || event.metaKey) return;
          const direction: Record<string, ArcadeDirection> = {
            ArrowLeft: 'left', ArrowUp: 'forward', ArrowRight: 'right', ArrowDown: 'back',
          };
          const move = direction[event.key];
          if (move) { event.preventDefault(); if (!event.repeat) send(move); }
        }}>
      <svg viewBox={`0 0 ${state.width * CELL} ${state.height * CELL}`} role="img"
        aria-label={`${state.game === 'kart' ? 'Race track' : 'Arena'} board. ${state.lastAction}`}
        className={styles.board}>
        <defs>
          <pattern id={`arcade-grid-${state.game}`} width={CELL} height={CELL} patternUnits="userSpaceOnUse">
            <path d={`M ${CELL} 0 L 0 0 0 ${CELL}`} fill="none" stroke="#34445c" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#arcade-grid-${state.game})`} />
        {state.game === 'kart' && checkpointPath && (
          <polygon points={checkpointPath} fill="none" stroke="#597a99" strokeWidth="8" strokeDasharray="12 10" />
        )}
        {state.walls.map((wall, index) => (
          <rect key={index} x={wall.x * CELL + 2} y={wall.y * CELL + 2}
            width={wall.width * CELL - 4} height={wall.height * CELL - 4} rx="6"
            fill={state.game === 'kart' ? '#263b52' : '#41506a'} stroke="#60738c" strokeWidth="2" />
        ))}
        {state.checkpoints.map((point, index) => (
          <g key={index} transform={`translate(${(point.x + .5) * CELL} ${(point.y + .5) * CELL})`}>
            <circle r="20" fill="#273e55" stroke="#78dbff" strokeWidth="3" />
            <text textAnchor="middle" dominantBaseline="central" fill="#fff" fontSize="20" fontWeight="bold">{index + 1}</text>
          </g>
        ))}
        {state.players.map((player, index) => (
          <g key={player.id} transform={`translate(${(player.x + .5) * CELL} ${(player.y + .5) * CELL})`}
            opacity={state.game === 'kart' || player.energy > 0 ? 1 : .35}>
            {state.turnId === player.id && <circle r="24" fill="none" stroke="#fff" strokeWidth="2" />}
            <g transform={`rotate(${player.heading * 90})`}>
              <path d="M 19 0 L -14 -15 L -9 0 L -14 15 Z" fill={COLORS[index % COLORS.length]} stroke="#0b1421" strokeWidth="2" />
            </g>
            <text textAnchor="middle" dominantBaseline="central" fill="#101827" fontSize="13" fontWeight="bold">{index + 1}</text>
          </g>
        ))}
      </svg>
      </div>
      <p className={styles.lastAction} role="status">{state.lastAction}</p>
      <div style={controls} aria-label="Player standings">
        {state.players.map((player, index) => (
          <span key={player.id} style={{ display: 'inline-flex', gap: 6, alignItems: 'center' }}>
            <span aria-hidden style={{ width: 12, height: 12, borderRadius: '50%', background: COLORS[index % COLORS.length] }} />
            {name(player.id)} Â· {state.game === 'kart' ? `${player.score}/8 checkpoints` : `${player.score} pts Â· ${player.energy} energy`}
            {player.id === playerId ? ' (you)' : ''}
          </span>
        ))}
      </div>
      {me && !state.winnerId && (
        <div className={styles.controls}>
          <div className={styles.directions} role="group" aria-label="Move direction">
            {directions.map(([direction, label]) => (
              <button key={direction} type="button" aria-label={label} title={label} disabled={!canMove}
                onClick={() => send(direction)}>
                <span aria-hidden>{({ left: '←', forward: '↑', right: '→', back: '↓' })[direction]}</span>
              </button>
            ))}
          </div>
          <label className={styles.toggle}>
            <input type="checkbox" checked={fire && canFire} disabled={!canMove || !canFire}
              onChange={(event) => setFire(event.currentTarget.checked)} />
            {state.game === 'kart' ? 'Boost' : 'Fire after move'}
          </label>
          <details className={styles.rules}>
            <summary>How to play</summary>
            <p>{state.game === 'kart'
              ? 'Follow checkpoints 1–4 twice. Boost moves up to two squares.'
              : 'Move or turn and fire along your heading up to three squares. Move without firing to recover energy.'}</p>
            <p>Focus the board and use the arrow keys, or use the direction buttons.</p>
          </details>
        </div>
      )}
    </section>
  );
}
