'use client';

import type { RoomActivityCommand, RoomActivitySession, RoomActivityState } from '../../../../../../packages/contracts/room-activities';
import styles from './room-party-board.module.css';

const colors: Record<string, string> = { coral: '#ff7f50', mint: '#3eb489', indigo: '#4b0082', amber: '#ffbf00', violet: '#8f00ff' };

export function RoomPartyBoard({ state, session, disabled, onCommand }: {
  state: Extract<RoomActivityState, { type: 'party' }>; session: RoomActivitySession; disabled: boolean;
  onCommand(command: RoomActivityCommand): void;
}) {
  const participating = session.players.some(p => p.id === session.viewerId);
  const submitted = !!state.submissions[session.viewerId];
  return <section className={styles.party} aria-label="Party game">
    <div className={styles.status}><strong>Round {state.round}</strong><span>{state.phase === 'vote' ? 'Vote for another player' : 'Choose an answer'}</span></div>
    <div className={styles.prompt}>
      {state.swatch && <span className={styles.swatch} style={{ background: state.swatch }} aria-label="Color to match" />}
      <h3>{state.prompt}</h3>
    </div>
    {state.phase === 'vote' ? <div className={styles.options}>{session.players.filter(p => p.id !== session.viewerId).map(p =>
      <button key={p.id} disabled={disabled || !participating || !state.submissions[p.id]}
        onClick={() => onCommand({ type: 'vote', playerId: p.id })}>
        <strong>{p.name}</strong><span>{state.submissions[p.id]}</span>
      </button>)}</div> : submitted ? <p role="status">Answer submitted. Waiting for the other players.</p> :
      <div className={styles.options}>{state.options.map(option =>
        <button key={option} disabled={disabled || !participating} onClick={() => onCommand({ type: 'answer', text: option })}>
          {colors[option] && <i style={{ background: colors[option] }} aria-hidden />}{option}
        </button>)}</div>}
    <div className={styles.scores}>{session.players.map(p => <span key={p.id}>{p.name} · {state.scores[p.id] ?? 0} pts</span>)}</div>
  </section>;
}
