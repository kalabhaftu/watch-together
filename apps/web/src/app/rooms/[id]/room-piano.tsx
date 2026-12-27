'use client';

import { useRef, useEffect, useState } from 'react';
import styles from './room-piano.module.css';

import { enableRoomPianoAudio, isRoomPianoAudioEnabled, observePiano, playRoomPianoNote } from './room-piano-audio';
export { playRoomPianoNote } from './room-piano-audio';

const notes = ['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const black = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);
const shortcuts: Record<string, number> = {
  a:60, w:61, s:62, e:63, d:64, f:65, t:66, g:67, y:68, h:69, u:70, j:71, k:72, o:73, l:74, p:75, ';':76,
};

export function RoomPiano({ disabled, onNote }: { disabled: boolean; onNote(pitch: number): void }) {
  const held = useRef(new Set<string>());
  const keyboard = useRef<HTMLDivElement>(null);
  const fingers = useRef(new Map<number, number>());
  const [compact, setCompact] = useState(false);
  const [octave, setOctave] = useState(60);
  const [audioEnabled, setAudioEnabled] = useState(isRoomPianoAudioEnabled);
  const [audioError, setAudioError] = useState(false);
  useEffect(() => {
    const element = keyboard.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setCompact(entry.contentRect.width < 610));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => observePiano(pitch => {
    const key = keyboard.current?.querySelector<HTMLButtonElement>('[data-pitch="' + pitch + '"]');
    key?.animate?.([{ background: '#62c79b', transform: 'translateY(3px)' }, { transform: 'translateY(0)' }], 300);
  }), []);
  const keys = Array.from({ length: compact ? 13 : 37 }, (_, i) => i + (compact ? octave : 48));
  const whites = keys.filter(p => !black(p));
  const shortcutOffset = compact ? octave - 60 : 0;
  let whiteIndex = 0;
  async function enableAudio() {
    const enabled = await enableRoomPianoAudio();
    setAudioEnabled(enabled);
    setAudioError(!enabled);
    return enabled;
  }
  function play(pitch: number) {
    if (disabled) return;
    if (isRoomPianoAudioEnabled()) playRoomPianoNote(pitch);
    else void enableAudio().then(enabled => { if (enabled) playRoomPianoNote(pitch); });
    onNote(pitch);
  }
  return <section className={styles.piano} aria-label="Shared piano">
    <div className={styles.tools}>
      {!audioEnabled && <button type="button" className="button-secondary" onClick={() => void enableAudio()}>Enable piano audio</button>}
      {compact && <><span>Octave</span>{[48, 60, 72].map(base => <button key={base} type="button"
        className="button-secondary" aria-pressed={octave === base} onClick={() => setOctave(base)}>{base / 12 - 1}</button>)}</>}
    </div>
    {audioError && <p role="status">Piano audio is unavailable. Check your browser audio settings and try again.</p>}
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
        const key = e.key.toLowerCase(), basePitch = shortcuts[key];
        if (basePitch === undefined || e.ctrlKey || e.metaKey || e.altKey || e.target !== e.currentTarget) return;
        const pitch = basePitch + shortcutOffset;
        if (!keys.includes(pitch)) return;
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
          <kbd>{Object.keys(shortcuts).find(key => shortcuts[key] + shortcutOffset === pitch)?.toUpperCase()}</kbd>
          {!isBlack && pitch % 12 === 0 && <span>{notes[0]}{Math.floor(pitch / 12) - 1}</span>}
        </button>;
      })}
    </div>
  </section>;
}
