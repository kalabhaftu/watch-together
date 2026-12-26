'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { SharedBrowserNekoInput } from './shared-browser-neko-adapter';
import {
  normalizeSharedBrowserAddress,
  sendSharedBrowserNavigation,
  type SharedBrowserNavigation as Navigation,
} from './shared-browser-remote-navigation';
import styles from './shared-browser-navigation.module.css';

export function SharedBrowserNavigation({ input, onBusyChange }: {
  input: SharedBrowserNekoInput;
  onBusyChange(busy: boolean): void;
}) {
  const activeInput = useRef<SharedBrowserNekoInput | null>(input);
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    activeInput.current = input;
    return () => {
      activeInput.current = null;
      onBusyChange(false);
    };
  }, [input, onBusyChange]);

  async function navigate(action: Navigation) {
    if (busy || activeInput.current !== input) return;
    setMessage('');
    setFailed(false);
    if (typeof action === 'object' && !normalizeSharedBrowserAddress(action.address)) {
      setFailed(true);
      setMessage('Enter a valid HTTP or HTTPS address without credentials.');
      return;
    }
    setBusy(true);
    onBusyChange(true);
    try {
      await sendSharedBrowserNavigation(input, action, () => activeInput.current === input);
      if (activeInput.current !== input) return;
      if (typeof action === 'object') setAddress('');
      setMessage('Navigation input sent.');
    } catch (error) {
      if (activeInput.current !== input) return;
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Browser navigation could not be sent.');
    } finally {
      if (activeInput.current === input) {
        setBusy(false);
        onBusyChange(false);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void navigate({ address });
  }

  return (
    <div className={styles.navigation}>
      <div className={styles.actions} role="group" aria-label="Remote browser navigation">
        <button className="button-secondary" type="button" disabled={busy} onClick={() => void navigate('back')}>Back</button>
        <button className="button-secondary" type="button" disabled={busy} onClick={() => void navigate('forward')}>Forward</button>
        <button className="button-secondary" type="button" disabled={busy} onClick={() => void navigate('refresh')}>Refresh</button>
      </div>
      <form className={styles.address} onSubmit={submit}>
        <label htmlFor="shared-browser-address">Open address</label>
        <div className={styles.addressInput}>
          <input
            id="shared-browser-address"
            type="url"
            value={address}
            onChange={(event) => setAddress(event.currentTarget.value)}
            placeholder="https://example.com"
            maxLength={2048}
            autoComplete="off"
            disabled={busy}
            required
          />
          <button className="button-secondary" type="submit" disabled={busy || !address.trim()}>{busy ? 'Sending…' : 'Go'}</button>
        </div>
      </form>
      {message ? <p role={failed ? 'alert' : 'status'}>{message}</p> : null}
    </div>
  );
}
