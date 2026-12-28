'use client';

import { useEffect, useRef, useState } from 'react';
import styles from './piano-keyboard.module.css';

const names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const isBlack = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);
const noteName = (pitch: number) => (names[pitch % 12] ?? "") + (Math.floor(pitch / 12) - 1);
const shortcuts: Record<string, number> = {
  z:0, s:1, x:2, d:3, c:4, v:5, g:6, b:7, h:8, n:9, j:10, m:11, ',':12,
  q:12, '2':13, w:14, '3':15, e:16, r:17, '5':18, t:19, '6':20, y:21, '7':22, u:23, i:24,
};

export function PianoKeyboard({ disabled, onNote, subscribe }: {
  disabled: boolean; onNote(pitch: number): void;
  subscribe?: (listener: (pitch: number) => void) => () => void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const held = useRef(new Set<string>());
  const pointers = useRef(new Map<number, number>());
  const [octave, setOctave] = useState(4);
  const [compact, setCompact] = useState(false);
  const [showKeys, setShowKeys] = useState(false);
  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => { if (entry) setCompact(entry.contentRect.width < 640); });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => subscribe?.(pitch => {
    const key = root.current?.querySelector<HTMLButtonElement>('[data-pitch="' + pitch + '"]');
    key?.animate?.([{ background: '#62c79b' }, { opacity: 1 }], 280);
  }), [subscribe]);
  const base = (octave + 1) * 12;
  const first = Math.max(21, base);
  const last = Math.min(108, base + (compact ? 12 : 24));
  const keys = Array.from({ length: last - first + 1 }, (_, i) => first + i);
  const whiteCount = keys.filter(pitch => !isBlack(pitch)).length;
  let whiteIndex = 0;
  function changeOctave(value: number) {
    held.current.clear();
    setOctave(Math.max(0, Math.min(7, value)));
  }
  function play(pitch: number) {
    if (!disabled && pitch >= 21 && pitch <= 108) onNote(pitch);
  }
  return <section className={styles.piano} aria-label="Shared piano">
    <div className={styles.tools}>
      <div className={styles.octaves}>
        <button type="button" aria-label="Lower octave" title="Lower octave" disabled={octave === 0} onClick={() => changeOctave(octave - 1)}>â€¹</button>
        <label>Octave <select value={octave} onChange={e => changeOctave(Number(e.target.value))}>
          {Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>{i}</option>)}
        </select></label>
        <button type="button" aria-label="Higher octave" title="Higher octave" disabled={octave === 7} onClick={() => changeOctave(octave + 1)}>â€º</button>
      </div>
      <button type="button" aria-pressed={showKeys} onClick={() => setShowKeys(!showKeys)}>Show shortcuts</button>
    </div>
    <div ref={root} className={styles.keys} tabIndex={0} aria-label="Piano keyboard"
      onBlur={() => held.current.clear()}
      onKeyDown={e => {
        if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault(); changeOctave(octave + (e.key === 'ArrowLeft' ? -1 : 1)); return;
        }
        const key = e.key.toLowerCase(), offset = shortcuts[key];
        if (offset === undefined || base + offset < first || base + offset > last) return;
        e.preventDefault(); e.stopPropagation();
        if (!held.current.has(key)) { held.current.add(key); play(base + offset); }
      }}
      onKeyUp={e => held.current.delete(e.key.toLowerCase())}
      onLostPointerCapture={e => pointers.current.delete(e.pointerId)}
      onPointerMove={e => {
        if (!pointers.current.has(e.pointerId)) return;
        const key = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLButtonElement>('[data-pitch]');
        if (!key || !e.currentTarget.contains(key)) return;
        const pitch = Number(key.dataset.pitch);
        if (pointers.current.get(e.pointerId) !== pitch) { pointers.current.set(e.pointerId, pitch); play(pitch); }
      }}>
      {keys.map(pitch => {
        const black = isBlack(pitch);
        const left = black ? (whiteIndex - .32) / whiteCount * 100 : whiteIndex++ / whiteCount * 100;
        const labels = Object.keys(shortcuts).filter(key => base + (shortcuts[key] ?? -1) === pitch);
        return <button key={pitch} type="button" tabIndex={-1} disabled={disabled} data-pitch={pitch}
          className={black ? styles.blackKey : styles.whiteKey}
          style={{ left: left + '%', width: (black ? .64 : 1) / whiteCount * 100 + '%' }}
          aria-label={noteName(pitch)}
          onPointerDown={e => {
            if (e.button !== 0) return;
            e.preventDefault(); root.current?.focus({ preventScroll: true });
            e.currentTarget.setPointerCapture(e.pointerId);
            pointers.current.set(e.pointerId, pitch); play(pitch);
          }}
          onClick={e => { if (e.detail === 0) play(pitch); }}>
          {showKeys && labels.length > 0 && <kbd>{labels.join('/').toUpperCase()}</kbd>}
          {!black && <span>{noteName(pitch)}</span>}
        </button>;
      })}
    </div>
    <small className={styles.hint}>Tap or slide to play. Focus the keys to use your keyboard. Arrow keys change octave.</small>
  </section>;
}
