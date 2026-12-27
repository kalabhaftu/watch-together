import type { Ref } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Copy01Icon } from '@hugeicons/core-free-icons';
import styles from './copy-value-field.module.css';

export function CopyValueField({ id, label, value, onCopy, disabled = false, inputRef }: {
  id: string;
  label: string;
  value: string;
  onCopy(): void;
  disabled?: boolean;
  inputRef?: Ref<HTMLInputElement>;
}) {
  return <div className={styles.field}>
    <label htmlFor={id}>{label}</label>
    <div className={styles.control}>
      <input id={id} ref={inputRef} readOnly value={value} onFocus={event => event.currentTarget.select()} />
      <button type="button" aria-label={`Copy ${label.toLowerCase()}`}
        title={`Copy ${label.toLowerCase()}`} onClick={onCopy} disabled={disabled}>
        <HugeiconsIcon icon={Copy01Icon} size={18} aria-hidden />
      </button>
    </div>
  </div>;
}
