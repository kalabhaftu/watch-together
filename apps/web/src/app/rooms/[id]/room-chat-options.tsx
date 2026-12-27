'use client';

import { MoreHorizontalIcon, VolumeHighIcon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useEffect, useRef, useState } from 'react';
import styles from './room-chat-options.module.css';

export function RoomChatOptions({ sound }: {
  sound: { enabled: boolean; changeEnabled(value: boolean): void };
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  return (
    <div ref={root} className={styles.root} onBlur={(event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }} onKeyDown={(event) => {
      if (event.key === 'Escape' && open) {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    }}>
      <button ref={trigger} type="button" title="Chat options" aria-label="Chat options"
        aria-expanded={open} onClick={() => setOpen(!open)}>
        <HugeiconsIcon icon={MoreHorizontalIcon} size={18} aria-hidden />
      </button>
      {open && <div className={styles.options}>
        <button type="button" role="switch" aria-checked={sound.enabled}
          onClick={() => sound.changeEnabled(!sound.enabled)}>
          <HugeiconsIcon icon={VolumeHighIcon} size={18} aria-hidden />
          <span>Background chat sounds</span>
          <span className={styles.state}>{sound.enabled ? 'On' : 'Off'}</span>
        </button>
      </div>}
    </div>
  );
}
