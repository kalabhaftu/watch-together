'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowLeft01Icon, ArrowRight01Icon, ArrowReloadHorizontalIcon } from '@hugeicons/core-free-icons';
import type { SharedBrowserNekoInput } from './shared-browser-neko-adapter';
import {
  normalizeSharedBrowserAddress,
  sendSharedBrowserNavigation,
  sendSharedBrowserText,
  type SharedBrowserNavigation as Navigation,
} from './shared-browser-remote-navigation';
import styles from './shared-browser-navigation.module.css';
import { browserDestination, type BrowserSearchProvider } from './shared-browser-search';
import { SharedBrowserTextEntry } from './shared-browser-text-entry';

export function SharedBrowserNavigation({ input, onBusyChange }: {
  input: SharedBrowserNekoInput;
  onBusyChange(busy: boolean): void;
}) {
  const activeInput = useRef<SharedBrowserNekoInput | null>(input);
  const cancelled = useRef(false);
  const [address, setAddress] = useState('');
  const [provider, setProvider] = useState<BrowserSearchProvider>('duckduckgo');
  useEffect(() => {
    try {
      if (localStorage.getItem('watch-browser-search') === 'google') setProvider('google');
    } catch { /* Storage may be unavailable. */ }
  }, []);
  function selectProvider(value: string) {
    if (value !== 'google' && value !== 'duckduckgo') return;
    setProvider(value);
    try { localStorage.setItem('watch-browser-search', value); } catch { /* Storage may be unavailable. */ }
  }
  const [busy, setBusy] = useState(false);
  const [sendingText, setSendingText] = useState(false);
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
    cancelled.current = false;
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

  async function sendText(text: string) {
    if (busy || activeInput.current !== input) return;
    cancelled.current = false;
    setBusy(true);
    setSendingText(true);
    setMessage('');
    setFailed(false);
    onBusyChange(true);
    try {
      await sendSharedBrowserText(input, text, () => activeInput.current === input && !cancelled.current);
      if (activeInput.current === input) setMessage('Text sent to the browser.');
    } catch {
      if (activeInput.current === input) {
        setFailed(true);
        setMessage('Text entry stopped. Some characters may have been sent.');
      }
    } finally {
      if (activeInput.current === input) {
        setBusy(false);
        setSendingText(false);
        onBusyChange(false);
      }
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const destination = browserDestination(address, provider);
    if (!destination) {
      setFailed(true);
      setMessage('Enter a valid HTTP or HTTPS address or search term.');
      return;
    }
    void navigate({ address: destination });
  }

  return (
    <div className={styles.navigation}>
      <div className={styles.actions} role="group" aria-label="Remote browser navigation">
        <button className="button-secondary" type="button" disabled={busy} onClick={() => void navigate('back')} aria-label="Back" title="Back"><HugeiconsIcon icon={ArrowLeft01Icon} size={18} aria-hidden /></button>
        <button className="button-secondary" type="button" disabled={busy} onClick={() => void navigate('forward')} aria-label="Forward" title="Forward"><HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden /></button>
        <button className="button-secondary" type="button" disabled={busy} onClick={() => void navigate('refresh')} aria-label="Refresh" title="Refresh"><HugeiconsIcon icon={ArrowReloadHorizontalIcon} size={18} aria-hidden /></button>
      </div>
      <form className={styles.address} onSubmit={submit}>
        <label className={styles.label} htmlFor="shared-browser-address">Address or search</label>
        <div className={styles.addressInput}>
          <input id="shared-browser-address" type="text" value={address}
            onChange={(event) => setAddress(event.currentTarget.value)}
            placeholder="Enter a URL or search" maxLength={2048} autoComplete="off" disabled={busy} required />
          <select aria-label="Search provider" value={provider} disabled={busy} onChange={event => selectProvider(event.currentTarget.value)}>
            <option value="duckduckgo">DuckDuckGo</option>
            <option value="google">Google</option>
          </select>
          <button className="button-secondary" type="submit" disabled={busy || !address.trim()}>{busy ? 'Sending…' : 'Go'}</button>
        </div>
      </form>
      <SharedBrowserTextEntry disabled={busy} sending={sendingText} onSend={(text) => void sendText(text)}
        onCancel={() => { cancelled.current = true; }} />
      {message ? <p role={failed ? 'alert' : 'status'}>{message}</p> : null}
    </div>
  );
}
