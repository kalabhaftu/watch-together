'use client';

import { useEffect, useRef, useState } from 'react';

export function PlaybackSpeedMenu({ value, rates, disabled, onChange }: {
  value: string; rates: string[]; disabled: boolean; onChange(value: string): void;
}) {
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  useEffect(() => { if (disabled) setOpen(false); }, [disabled]);
  return <div className="playback-speed-menu" ref={root} onKeyDown={event => {
    if (event.key === 'Escape' && open) {
      event.stopPropagation(); setOpen(false); trigger.current?.focus();
    }
  }}>
    <button ref={trigger} type="button" disabled={disabled} aria-label="Playback speed"
      aria-expanded={open} onClick={() => setOpen(!open)}>
      {value}×
    </button>
    {open && <div className="playback-speed-options" role="group" aria-label="Playback speed">
      {rates.map(rate => <button key={rate} type="button" aria-pressed={rate === value}
        onClick={() => { onChange(rate); setOpen(false); trigger.current?.focus(); }}>{rate}×</button>)}
    </div>}
  </div>;
}
