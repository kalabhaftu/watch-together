'use client';

import { useState, type PointerEvent } from 'react';
import type { ActivityPoint, RoomActivityKind, RoomActivityState, RoomActivityCommand } from '../../../../../../packages/contracts/room-activities';
import styles from './room-table-game.module.css';

type TableState = Extract<RoomActivityState, { type: 'table' }>;

function endpoint(from: ActivityPoint, angle: number): ActivityPoint {
  const dx = Math.cos(angle * Math.PI / 180), dy = Math.sin(angle * Math.PI / 180);
  const distance = Math.min(250, dx > 0 ? (1000 - from.x) / dx : dx < 0 ? -from.x / dx : Infinity,
    dy > 0 ? (600 - from.y) / dy : dy < 0 ? -from.y / dy : Infinity);
  return { x: Math.max(0, Math.min(1000, from.x + dx * distance)), y: Math.max(0, Math.min(600, from.y + dy * distance)) };
}

export function RoomTableGame({ state, kind, viewerId, turnName, disabled, onCommand }: {
  state: TableState; kind: RoomActivityKind; viewerId: string; turnName: string; disabled: boolean;
  onCommand(command: RoomActivityCommand): void;
}) {
  const [angle, setAngle] = useState(0);
  const [power, setPower] = useState(70);
  const origin = state.pieces.find(p => p.id === viewerId) ?? state.pieces.find(p => p.kind === 'cue' || p.kind === 'ball' || p.kind === 'launch');
  const canShoot = !disabled && state.turnId === viewerId && !!origin;
  const aim = origin ? endpoint(origin, angle) : null;
  function aimAt(event: PointerEvent<SVGSVGElement>) {
    if (!canShoot || !origin) return;
    const matrix = event.currentTarget.getScreenCTM();
    if (!matrix) return;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    if (Math.hypot(point.x - origin.x, point.y - origin.y) > 2)
      setAngle((Math.atan2(point.y - origin.y, point.x - origin.x) * 180 / Math.PI + 360) % 360);
  }
  function shoot() {
    if (canShoot && origin && aim && Math.hypot(aim.x - origin.x, aim.y - origin.y) >= 1)
      onCommand({ type: 'shot', from: { x: origin.x, y: origin.y }, to: aim, power });
  }
  const pool = kind === 'pool', tennis = kind === 'table-tennis';
  const golf = kind === 'mini-golf', shuffle = kind === 'shuffleboard', corn = kind === 'cornhole';
  return <section className={styles.game} aria-label="Table game">
    <div className={styles.status}><strong>{state.turnId ? 'Turn · ' + turnName : 'Game finished'}</strong>
      <span>{canShoot ? 'Move your pointer over the table to aim' : 'Waiting for the next shot'}</span></div>
    <svg className={styles.table} viewBox="0 0 1000 600" role="img" aria-label="Game table and current aim"
      onPointerMove={aimAt} onPointerDown={aimAt} data-game={kind}>
      <rect x="0" y="0" width="1000" height="600" rx="22" fill={pool ? '#68462d' : shuffle || corn ? '#9b653b' : '#263e35'} />
      <rect x="12" y="12" width="976" height="576" rx="14" fill={pool ? '#197448' : tennis ? '#246394' : golf ? '#398354' : '#ba8956'} />
      {pool && [[12,12],[500,12],[988,12],[12,588],[500,588],[988,588]].map(([x,y], i) =>
        <circle key={i} cx={x} cy={y} r="20" fill="#161b19" />)}
      {tennis && <g fill="none" stroke="#d5eafa" strokeWidth="4">
        <rect x="27" y="27" width="946" height="546" /><path d="M500 12 V588 M27 300 H973" />
        <path d="M500 12 V588" stroke="#152b3c" strokeWidth="11" strokeDasharray="4 5" />
      </g>}
      {shuffle && <g fill="none" stroke="#f2d5a1" strokeWidth="3">
        {[700,800,900].map((x,i) => <g key={x}><path d={`M${x} 20 V580`} />
          <text x={x + 42} y="55" fill="#593517" stroke="none" fontSize="28">{i+1}</text></g>)}
      </g>}
      {state.obstacles?.map((o,i) => <rect key={i} {...o} rx="8" fill={golf ? '#846342' : '#d4a86f'} stroke="#684523" strokeWidth="4" />)}
      {state.goal && !tennis && !shuffle && <circle cx={state.goal.x} cy={state.goal.y} r={corn ? 27 : 19} fill="#1d2523" stroke="#d9e5c7" strokeWidth="3" />}
      {canShoot && origin && aim && <g pointerEvents="none">
        <line x1={origin.x} y1={origin.y} x2={aim.x} y2={aim.y} stroke="white" strokeWidth="3" strokeDasharray="9 7" />
        <circle cx={aim.x} cy={aim.y} r="8" fill="none" stroke="white" strokeWidth="3" />
      </g>}
      {state.pieces.map(p => <g key={p.id}>
        <circle cx={p.x+2} cy={p.y+3} r="13" fill="#0005" />
        <circle cx={p.x} cy={p.y} r="12" fill={p.kind === 'stripe' ? '#fff' : p.color} stroke="#26302b" strokeWidth="1.5" />
        {p.kind === 'stripe' && <path d={`M${p.x-10} ${p.y-5} h20 v10 h-20 Z`} fill={p.color} />}
        {p.id.startsWith('ball-') && <><circle cx={p.x} cy={p.y} r="6" fill="white" />
          <text x={p.x} y={p.y+3} textAnchor="middle" fontSize="9" fill="#111">{p.id.slice(5)}</text></>}
      </g>)}
    </svg>
    <div className={styles.controls}>
      <label>Direction <input type="range" min="0" max="359" value={Math.round(angle)} onChange={e => setAngle(+e.target.value)} disabled={!canShoot} />
        <output>{Math.round(angle)}°</output></label>
      <label>Power <input type="range" min="1" max="100" value={power} onChange={e => setPower(+e.target.value)} disabled={!canShoot} />
        <output>{power}%</output></label>
      <button type="button" disabled={!canShoot} onClick={shoot}>Take shot</button>
    </div>
  </section>;
}
