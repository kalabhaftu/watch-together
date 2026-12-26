'use client';

import { useState } from 'react';
import type { RoomActivityCommand, RoomActivitySession, RoomActivityState } from '../../../../../../packages/contracts/room-activities';
import styles from './room-chess-board.module.css';

const glyphs: Record<string, string> = {
  K:'♚', Q:'♛', R:'♜', B:'♝', N:'♞', P:'♟', k:'♚', q:'♛', r:'♜', b:'♝', n:'♞', p:'♟',
};
const names: Record<string, string> = { k:'king', q:'queen', r:'rook', b:'bishop', n:'knight', p:'pawn' };
const squareName = (i: number) => 'abcdefgh'[i % 8] + (8 - Math.floor(i / 8));
type Promotion = 'q' | 'r' | 'b' | 'n';

export function RoomChessBoard({ state, session, disabled, onCommand }: {
  state: Extract<RoomActivityState, { type: 'chess' }>; session: RoomActivitySession; disabled: boolean;
  onCommand(command: RoomActivityCommand): void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [promotion, setPromotion] = useState<{ from: number; to: number } | null>(null);
  const side = session.players.findIndex(p => p.id === session.viewerId);
  const canMove = !disabled && state.turnId === session.viewerId && side >= 0;
  const own = (p: string) => p !== '.' && (side === 0 ? p === p.toUpperCase() : side === 1 && p === p.toLowerCase());
  const squares = Array.from({ length: 64 }, (_, i) => side === 1 ? 63 - i : i);
  function choose(i: number) {
    if (!canMove) return;
    const piece = state.board[i] ?? '.';
    if (own(piece)) { setSelected(selected === i ? null : i); return; }
    if (selected === null) return;
    const from = selected, moving = state.board[from];
    if (moving?.toLowerCase() === 'p' && (i < 8 || i >= 56)) setPromotion({ from, to: i });
    else onCommand({ type: 'chess-move', from, to: i });
    setSelected(null);
  }
  function promote(piece: Promotion) {
    if (promotion && canMove) onCommand({ type: 'chess-move', ...promotion, promotion: piece });
    setPromotion(null);
  }
  return <section className={styles.chessGame}>
    <p role="status">{state.check ? 'Check · ' : ''}{state.turnId === session.viewerId ? 'Your turn' : state.turnId ? 'Waiting for opponent' : 'Game finished'}</p>
    <div className={styles.board} aria-label="Chess board">{squares.map((i, display) => {
      const piece = state.board[i] ?? '.', light = (Math.floor(i / 8) + i % 8) % 2 === 0;
      const color = piece === piece.toUpperCase() ? 'white' : 'black';
      return <button key={i} type="button" data-light={light} data-selected={selected === i}
        disabled={!canMove} aria-pressed={selected === i}
        aria-label={squareName(i) + (piece === '.' ? ' empty' : ' ' + color + ' ' + names[piece.toLowerCase()])}
        onClick={() => choose(i)}>
        {piece !== '.' && <span className={color === 'white' ? styles.white : styles.black}>{glyphs[piece]}</span>}
        {display % 8 === 0 && <small className={styles.rank}>{8 - Math.floor(i / 8)}</small>}
        {display >= 56 && <small className={styles.file}>{'abcdefgh'[i % 8]}</small>}
      </button>;
    })}</div>
    {promotion && <div className={styles.promotion} role="group" aria-label="Promote pawn">
      <strong>Promote to</strong>
      {(['q','r','b','n'] as const).map(p => <button type="button" key={p} onClick={() => promote(p)}>{names[p]}</button>)}
      <button type="button" onClick={() => setPromotion(null)}>Cancel</button>
    </div>}
  </section>;
}
