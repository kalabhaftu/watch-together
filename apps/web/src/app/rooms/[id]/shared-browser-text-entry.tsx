'use client';

import { useState, type FormEvent } from 'react';
import { isSharedBrowserText, SHARED_BROWSER_TEXT_LIMIT } from './shared-browser-remote-navigation';
import styles from './shared-browser-navigation.module.css';

export function SharedBrowserTextEntry({ disabled, sending, onSend, onCancel }: {
  disabled: boolean;
  sending: boolean;
  onSend(text: string): void;
  onCancel(): void;
}) {
  const [text, setText] = useState('');
  const [invalid, setInvalid] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled) return;
    if (!isSharedBrowserText(text)) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    setText('');
    onSend(text);
  }

  return (
    <form className={styles.address} onSubmit={submit}>
      <label className={styles.label} htmlFor="shared-browser-text">Type into the focused browser field</label>
      <div className={styles.addressInput}>
        <input id="shared-browser-text" type="text" value={text} maxLength={SHARED_BROWSER_TEXT_LIMIT}
          autoComplete="off" autoCapitalize="none" spellCheck={false} disabled={disabled}
          onChange={(event) => { setText(event.currentTarget.value); setInvalid(false); }}
          onPaste={(event) => event.preventDefault()} onDrop={(event) => event.preventDefault()} />
        <button className="button-secondary" type="submit" disabled={disabled || !text}>Send text</button>
        {sending && <button className="button-secondary" type="button" onClick={onCancel}>Stop</button>}
      </div>
      <p>Select the destination field in the browser first. Sends up to 128 ASCII characters without pressing Enter.</p>
      {invalid && <p role="alert">Use up to 128 printable ASCII characters.</p>}
    </form>
  );
}
