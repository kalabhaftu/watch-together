'use client';

import { useState } from 'react';
import type { RoomActivityCommand, RoomActivityState } from '../../../../../../packages/contracts/room-activities';
import styles from './room-word-board.module.css';

export function RoomWordBoard({ state, canGuess, turnName, onCommand }: {
  state: Extract<RoomActivityState, { type: 'word' }>; canGuess: boolean; turnName: string;
  onCommand(command: RoomActivityCommand): void;
}) {
  const [answer, setAnswer] = useState('');
  return <section className={styles.game} aria-label="Word game">
    <div className={styles.status}><strong>Round {state.round}</strong><span>{state.remaining} misses left</span>
      <span>{canGuess ? 'Your turn' : 'Turn · ' + turnName}</span></div>
    <div className={styles.word} aria-label={'Word pattern ' + state.pattern}>
      {[...state.pattern].map((letter, i) => <span key={i}>{letter === '_' ? '' : letter.toUpperCase()}</span>)}
    </div>
    <div className={styles.keyboard} aria-label="Guess a letter">
      {[...'abcdefghijklmnopqrstuvwxyz'].map(letter => <button key={letter} type="button"
        disabled={!canGuess || state.guesses.includes(letter)} onClick={() => onCommand({ type: 'guess', text: letter })}>
        {letter.toUpperCase()}</button>)}
    </div>
    <form onSubmit={e => { e.preventDefault(); if (canGuess && answer.trim()) { onCommand({ type: 'answer', text: answer }); setAnswer(''); } }}>
      <input value={answer} onChange={e => setAnswer(e.target.value)} maxLength={80} placeholder="Guess the whole word" aria-label="Whole word" />
      <button disabled={!canGuess || !answer.trim()}>Submit word</button>
    </form>
  </section>;
}
