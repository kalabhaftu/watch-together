'use client';

import { useRef } from 'react';
import styles from './room-piano.module.css';

let audio: AudioContext | undefined;
export function playRoomPianoNote(pitch: number) {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
    const osc = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    osc.type = 'triangle';
    osc.frequency.value = 440 * Math.pow(2, (pitch - 69) / 12);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
    osc.connect(gain); gain.connect(audio.destination); osc.start(now); osc.stop(now + 0.67);
    osc.onended = () => { osc.disconnect(); gain.disconnect(); };
  } catch {}
}

const notes = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const black = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);
const keys = Array.from({ length: 37 }, (_, i) => i + 48);
const shortcuts: Record<string, number> = {
  a:60, w:61, s:62, e:63, d:64, f:65, t:66, g:67, y:68, h:69, u:70, j:71, k:72, o:73, l:74, p:75, ';':76,
};

export function RoomPiano({ disabled, onNote }: { disabled: boolean; onNote(pitch: number): void }) {
  const held = useRef(new Set<string>());
  const whites = keys.filter(p => !black(p));
  let whiteIndex = 0;
  function play(pitch: number) {
    if (disabled) return;
    playRoomPianoNote(pitch);
    onNote(pitch);
  }
  return <section className={styles.piano} aria-label="Shared piano">
    <p>Play the keys with your pointer or keyboard. Focus the piano and use A–L and W, E, T, Y, U, O, P.</p>
    <div className={styles.keys} tabIndex={0} aria-label="Piano keyboard" onBlur={() => held.current.clear()}
      onKeyDown={e => {
        const key = e.key.toLowerCase(), pitch = shortcuts[key];
        if (pitch === undefined || e.ctrlKey || e.metaKey || e.altKey || e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!held.current.has(key)) { held.current.add(key); play(pitch); }
      }} onKeyUp={e => held.current.delete(e.key.toLowerCase())}>
      {keys.map(pitch => {
        const isBlack = black(pitch);
        const left = isBlack ? (whiteIndex - 0.32) / whites.length * 100 : whiteIndex++ / whites.length * 100;
        return <button key={pitch} type="button" tabIndex={-1} disabled={disabled}
          className={isBlack ? styles.blackKey : styles.whiteKey}
          style={{ left: left + '%', width: (isBlack ? 0.64 : 1) / whites.length * 100 + '%' }}
          aria-label={notes[pitch % 12] + (Math.floor(pitch / 12) - 1)}
          onPointerDown={e => { e.preventDefault(); play(pitch); }}
          onClick={e => { if (e.detail === 0) play(pitch); }}>
          {!isBlack && pitch % 12 === 0 && <span>{notes[0]}{Math.floor(pitch / 12) - 1}</span>}
        </button>;
      })}
    </div>
  </section>;
}
