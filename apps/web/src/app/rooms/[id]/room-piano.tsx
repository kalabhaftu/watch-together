'use client';

import { useRef, useEffect } from 'react';
import styles from './room-piano.module.css';

import { observePiano, playRoomPianoNote } from './room-piano-audio';
export { playRoomPianoNote } from './room-piano-audio';

const notes = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const black = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);
const keys = Array.from({ length: 37 }, (_, i) => i + 48);
const shortcuts: Record<string, number> = {
  a:60, w:61, s:62, e:63, d:64, f:65, t:66, g:67, y:68, h:69, u:70, j:71, k:72, o:73, l:74, p:75, ';':76,
};

export function RoomPiano({ disabled, onNote }: { disabled: boolean; onNote(pitch: number): void }) {
  const held = useRef(new Set<string>());
  const keyboard = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, number>());
  useEffect(() => observePiano(pitch => {
    const key = keyboard.current?.querySelector<HTMLButtonElement>('[data-pitch="' + pitch + '"]');
    key?.animate?.([{ background: '#62c79b', transform: 'translateY(3px)' }, { transform: 'translateY(0)' }], 300);
  }), []);
  const whites = keys.filter(p => !black(p));
  let whiteIndex = 0;
  function play(pitch: number) {
    if (disabled) return;
    playRoomPianoNote(pitch);
    onNote(pitch);
  }
  return <section className={styles.piano} aria-label="Shared piano">
    <p>Tap or slide across the keys. For keyboard shortcuts, select the piano first.</p>
    <div ref={keyboard} className={styles.keys}
      onPointerMove={event => {
        if (!fingers.current.has(event.pointerId)) return;
        const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('button');
        const pitch = Number(target?.dataset.pitch);
        if (!target || !event.currentTarget.contains(target) || !Number.isFinite(pitch) || fingers.current.get(event.pointerId) === pitch) return;
        fingers.current.set(event.pointerId, pitch);
        play(pitch);
      }}
      onLostPointerCapture={event => fingers.current.delete(event.pointerId)} tabIndex={0} aria-label="Piano keyboard" onBlur={() => held.current.clear()}
      onKeyDown={e => {
        const key = e.key.toLowerCase(), pitch = shortcuts[key];
        if (pitch === undefined || e.ctrlKey || e.metaKey || e.altKey || e.target !== e.currentTarget) return;
        e.preventDefault(); e.stopPropagation();
        if (!held.current.has(key)) { held.current.add(key); play(pitch); }
      }} onKeyUp={e => held.current.delete(e.key.toLowerCase())}>
      {keys.map(pitch => {
        const isBlack = black(pitch);
        const left = isBlack ? (whiteIndex - 0.32) / whites.length * 100 : whiteIndex++ / whites.length * 100;
        return <button key={pitch} type="button" tabIndex={-1} disabled={disabled}
          className={isBlack ? styles.blackKey : styles.whiteKey}
          style={{ left: left + '%', width: (isBlack ? 0.64 : 1) / whites.length * 100 + '%' }}
          aria-label={notes[pitch % 12] + (Math.floor(pitch / 12) - 1)}
          data-pitch={pitch}
          onPointerDown={e => {
            if (e.button !== 0) return;
            e.preventDefault();
            keyboard.current?.focus({ preventScroll: true });
            e.currentTarget.setPointerCapture(e.pointerId);
            fingers.current.set(e.pointerId, pitch);
            play(pitch);
          }}
          onClick={e => { if (e.detail === 0) play(pitch); }}>
          <kbd>{Object.keys(shortcuts).find(key => shortcuts[key] === pitch)?.toUpperCase()}</kbd>
          {!isBlack && pitch % 12 === 0 && <span>{notes[0]}{Math.floor(pitch / 12) - 1}</span>}
        </button>;
      })}
    </div>
  </section>;
}
