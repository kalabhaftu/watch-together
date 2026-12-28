'use client';

import { useEffect, useRef, useState } from 'react';
import { PianoKeyRow } from './piano-key-row';
import styles from './piano-keyboard.module.css';

const shortcuts: Record<string, number> = {
  z:0, s:1, x:2, d:3, c:4, f:5, g:6, b:7, h:8, n:9, j:10, m:11,
  q:12, '2':13, w:14, '3':15, e:16, r:17, '5':18, t:19, '6':20, y:21, '7':22, u:23,
};

function Chevron({ up }: { up: boolean }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
    <path d={up ? 'M6 15l6-6 6 6' : 'M6 9l6 6 6-6'} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>;
}

export function PianoKeyboard({ disabled, onNote, subscribe }: {
  disabled: boolean; onNote(pitch: number): void;
  subscribe?: (listener: (pitch: number) => void) => () => void;
}) {
  const section = useRef<HTMLElement>(null);
  const keyboard = useRef<HTMLDivElement>(null);
  const held = useRef(new Set<string>());
  const pointers = useRef(new Map<number, number>());
  const [octave, setOctave] = useState(3);
  const [width, setWidth] = useState(800);
  const [activeRow, setActiveRow] = useState(0);
  const [showKeys, setShowKeys] = useState(true);
  useEffect(() => {
    const element = section.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => { if (entry) setWidth(entry.contentRect.width); });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => subscribe?.(pitch => {
    keyboard.current?.querySelector<HTMLButtonElement>('[data-pitch="' + pitch + '"]')
      ?.animate?.([{ background: '#62c79b' }, { opacity: 1 }], 280);
  }), [subscribe]);
  const rowCount = width < 520 ? 1 : 2;
  const rowOctaves = width >= 800 ? 2 : 1;
  const base = (octave + 1) * 12;
  const rows = Array.from({ length: rowCount }, (_, i) => {
    const start = base + i * rowOctaves * 12;
    const end = start + rowOctaves * 12;
    return { start: Math.max(21, start), end: Math.min(109, end >= 108 ? 109 : end) };
  }).filter(row => row.start < row.end);
  const selectedRow = Math.min(activeRow, rows.length - 1);
  function changeOctave(value: number) {
    held.current.clear();
    setActiveRow(0);
    setOctave(Math.max(0, Math.min(7, value)));
  }
  function play(pitch: number) {
    if (!disabled && pitch >= 21 && pitch <= 108) onNote(pitch);
  }
  function selectRow(index: number) {
    held.current.clear();
    setActiveRow(index);
    keyboard.current?.focus({ preventScroll: true });
  }
  return <section ref={section} className={styles.piano} aria-label="Shared piano">
    <div className={styles.tools}>
      <div className={styles.octaves}>
        <button type="button" aria-label="Lower octave" title="Lower octave" disabled={octave === 0} onClick={() => changeOctave(octave - 1)}><Chevron up={false} /></button>
        <label>Start octave <select value={octave} onChange={e => changeOctave(Number(e.target.value))}>
          {Array.from({ length: 8 }, (_, i) => <option key={i} value={i}>{i}</option>)}
        </select></label>
        <button type="button" aria-label="Higher octave" title="Higher octave" disabled={octave === 7} onClick={() => changeOctave(octave + 1)}><Chevron up /></button>
      </div>
      <button type="button" aria-pressed={showKeys} onClick={() => setShowKeys(!showKeys)}>Key labels</button>
    </div>
    <div ref={keyboard} className={styles.keyboard} data-piano-keyboard="" tabIndex={0} role="group" aria-label="Piano keyboard"
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) held.current.clear(); }}
      onKeyDown={e => {
        if (e.target !== e.currentTarget || e.ctrlKey || e.metaKey || e.altKey) return;
        e.stopPropagation();
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault(); changeOctave(octave + (e.key === 'ArrowLeft' ? -1 : 1)); return;
        }
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault(); setActiveRow(Math.max(0, Math.min(rows.length - 1, selectedRow + (e.key === 'ArrowUp' ? -1 : 1)))); return;
        }
        const key = e.key.toLowerCase(), offset = shortcuts[key];
        const rowBase = base + selectedRow * rowOctaves * 12;
        const pitch = rowBase + (offset ?? -1000);
        const row = rows[selectedRow];
        if (offset === undefined || !row || pitch < row.start || pitch >= row.end) return;
        e.preventDefault();
        if (!held.current.has(key)) { held.current.add(key); play(pitch); }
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
      {rows.map((row, index) => <PianoKeyRow key={index} first={row.start} end={row.end}
        base={base + index * rowOctaves * 12} selected={selectedRow === index} showKeys={showKeys}
        showSelector={rows.length > 1} shortcuts={shortcuts} disabled={disabled}
        onSelect={() => selectRow(index)}
        onPress={(event, pitch) => {
          event.preventDefault(); setActiveRow(index); keyboard.current?.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId); pointers.current.set(event.pointerId, pitch); play(pitch);
        }} onClickNote={play} />)}
    </div>
    <details className={styles.hint}>
      <summary>Keyboard help</summary>
      <p>Focus the piano to play. Up and down select a row. Left and right change the starting octave. The letter and number keys play the selected row.</p>
    </details>
  </section>;
}
