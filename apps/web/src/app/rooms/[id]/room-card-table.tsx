'use client';
import { ThemeSelect } from '../../ui/theme-select';


import { useState } from 'react';
import type { ActivityCard, RoomActivityCommand, RoomActivitySession, RoomActivityState } from '../../../../../../packages/contracts/room-activities';
import styles from './room-card-table.module.css';

type CardsState = Extract<RoomActivityState, { type: 'cards' }>;
const suits: Record<string, string> = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠' };
const colors = ['red', 'blue', 'green', 'yellow'] as const;

function CardFace({ card }: { card: ActivityCard }) {
  return <span className={styles.face} data-color={card.color ?? (['hearts','diamonds'].includes(card.suit ?? '') ? 'red' : 'dark')}>
    <small>{card.value} {suits[card.suit ?? '']}</small>
    <b>{suits[card.suit ?? ''] ?? card.value}</b>
  </span>;
}

export function RoomCardTable({ state, session, disabled, onCommand }: {
  state: CardsState; session: RoomActivitySession; disabled: boolean; onCommand(command: RoomActivityCommand): void;
}) {
  const [color, setColor] = useState('red');
  const [raise, setRaise] = useState(10);
  const colorGame = session.kind === 'color-cards';
  const turn = state.turnId === session.viewerId && !disabled;
  const playerName = (id: string | null) => session.players.find(p => p.id === id)?.name ?? 'Waiting';
  return <section className={styles.table} aria-label="Card table">
    <div className={styles.status}><strong>{turn ? 'Your turn' : 'Turn · ' + playerName(state.turnId)}</strong>
      <span>{colorGame ? 'Draw or play a matching card' : state.phase + ' · Pot ' + state.pot + ' · Bet ' + state.currentBet}</span></div>
    <div className={styles.players}>{session.players.map(p => <span key={p.id} data-active={p.id === state.turnId}>
      {p.name}{p.id === session.viewerId ? ' (you)' : ''} · {state.handCounts[p.id] ?? 0} cards
      {!colorGame && ' · ' + (state.chips[p.id] ?? 0) + ' chips'}
    </span>)}</div>
    <div className={styles.center}>
      {colorGame && state.discard && <div><small>Discard</small><CardFace card={state.discard} /></div>}
      {!colorGame && <div><small>Community cards</small><div className={styles.hand}>
        {state.community.length ? state.community.map(c => <CardFace key={c.id} card={c} />) : <span>Dealt after preflop</span>}
      </div></div>}
      <div><small>Deck</small><strong className={styles.deck}>{state.deckCount}</strong></div>
    </div>
    <div><h3>Your hand</h3><div className={styles.hand}>{state.hand.map(c => {
      const playable = !colorGame || c.color === 'wild' || c.color === state.discard?.color || c.value === state.discard?.value;
      return colorGame ? <button key={c.id} type="button" disabled={!turn || !playable}
        aria-label={c.value + ' ' + c.color} onClick={() => onCommand({ type: 'card', cardId: c.id, color })}><CardFace card={c} /></button>
        : <CardFace key={c.id} card={c} />;
    })}</div></div>
    <div className={styles.actions}>
      {colorGame ? <>
        <label>Wild color <ThemeSelect value={color} onChange={e => setColor(e.target.value)}>
          {colors.map(c => <option key={c}>{c}</option>)}</ThemeSelect></label>
        <button disabled={!turn} onClick={() => onCommand({ type: 'draw-card' })}>Draw card</button>
      </> : <>
        <button disabled={!turn} onClick={() => onCommand({ type: state.toCall ? 'call' : 'check' })}>{state.toCall ? 'Call ' + state.toCall : 'Check'}</button>
        <button disabled={!turn} onClick={() => onCommand({ type: 'fold' })}>Fold</button>
        <label>Raise by <input type="number" min="10" max={Math.max(10, 1000 - state.currentBet)} step="10" value={raise}
          onChange={e => setRaise(+e.target.value)} /></label>
        <button disabled={!turn || !Number.isInteger(raise) || raise < 10 || state.currentBet + raise > 1000}
          onClick={() => onCommand({ type: 'raise', amount: state.currentBet + raise })}>Raise to {state.currentBet + raise}</button>
      </>}
    </div>
    {state.revealedHands && Object.entries(state.revealedHands).map(([id, cards]) =>
      <div key={id}><h3>{playerName(id)}</h3><div className={styles.hand}>{cards.map(c => <CardFace key={c.id} card={c} />)}</div></div>)}
  </section>;
}
