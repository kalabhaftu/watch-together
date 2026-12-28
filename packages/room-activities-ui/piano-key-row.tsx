import type { PointerEvent } from 'react';
import styles from './piano-keyboard.module.css';

const names = ['C','C#','D','D#','E','F','F#','G','G#','A','A#','B'];
const black = (pitch: number) => [1, 3, 6, 8, 10].includes(pitch % 12);
const name = (pitch: number) => (names[pitch % 12] ?? '') + (Math.floor(pitch / 12) - 1);

export function PianoKeyRow({ first, end, base, selected, showKeys, showSelector, shortcuts, disabled, onSelect, onPress, onClickNote }: {
  first: number; end: number; base: number; selected: boolean; showKeys: boolean; showSelector: boolean;
  shortcuts: Record<string, number>; disabled: boolean;
  onSelect(): void; onPress(event: PointerEvent<HTMLButtonElement>, pitch: number): void; onClickNote(pitch: number): void;
}) {
  const keys = Array.from({ length: end - first }, (_, i) => first + i);
  const whites = keys.filter(pitch => !black(pitch)).length;
  let whiteIndex = 0;
  return <div className={styles.row} data-selected={selected}>
    {showSelector && <button className={styles.rowSelect} data-piano-control="" type="button" aria-pressed={selected}
      aria-label={'Use keyboard shortcuts for ' + name(first) + ' to ' + name(end - 1)} onClick={onSelect}>
      {name(first)} to {name(end - 1)} <span>{selected ? 'Keyboard active' : 'Select for keyboard'}</span>
    </button>}
    <div className={styles.keys}>
      {keys.map(pitch => {
        const isBlack = black(pitch);
        const left = isBlack ? (whiteIndex - .32) / whites * 100 : whiteIndex++ / whites * 100;
        const label = Object.keys(shortcuts).find(key => base + (shortcuts[key] ?? -1) === pitch);
        return <button key={pitch} type="button" tabIndex={-1} disabled={disabled} data-pitch={pitch}
          className={isBlack ? styles.blackKey : styles.whiteKey}
          style={{ left: left + '%', width: (isBlack ? .64 : 1) / whites * 100 + '%' }}
          aria-label={name(pitch)}
          onPointerDown={event => { if (event.button === 0) onPress(event, pitch); }}
          onClick={event => { if (event.detail === 0) onClickNote(pitch); }}>
          {showKeys && selected && label && <kbd>{label.toUpperCase()}</kbd>}
          {!isBlack && <span>{name(pitch)}</span>}
        </button>;
      })}
    </div>
  </div>;
}
