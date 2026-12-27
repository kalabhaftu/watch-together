'use client';

import { useEffect, useState } from 'react';
import styles from './theme-color-input.module.css';

const COLORS = ['#FFFFFF', '#242424', '#E44747', '#E89B35', '#35A86C', '#397DD8', '#8B5CD6', '#D75C9D'];

export function ThemeColorInput({ id, value, disabled, onChange }: {
  id: string; value: string; disabled?: boolean; onChange(value: string): void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const valid = /^#[0-9a-f]{6}$/i.test(draft);
  const color = /^#[0-9a-f]{6}$/i.test(value) ? value : '#FFFFFF';

  function change(next: string) {
    setDraft(next);
    onChange(/^#[0-9a-f]{6}$/i.test(next) ? next.toUpperCase() : next);
  }

  return <div className={styles.control}>
    <div className={styles.swatches} role="group" aria-label="Color presets">
      {COLORS.map(preset => <button key={preset} type="button" disabled={disabled}
        aria-label={preset} aria-pressed={color.toUpperCase() === preset}
        className={styles.swatch} style={{ backgroundColor: preset }}
        onClick={() => { setDraft(preset); onChange(preset); }} />)}
    </div>
    <div className={styles.entry}>
      <span className={styles.preview} style={{ backgroundColor: color }} aria-hidden />
      <input id={id} type="text" value={draft} disabled={disabled} maxLength={7}
        aria-invalid={!valid} autoComplete="off" spellCheck={false}
        onChange={event => change(event.currentTarget.value)} />
    </div>
    {!valid && <small>Enter a six-digit hex color, such as #FFFFFF.</small>}
  </div>;
}
