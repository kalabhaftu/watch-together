'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { normalizeRoomSlug } from '../../../../../../packages/contracts/room-slug';
import { useRoomSlug } from './use-room-slug';

export function RoomSlugPanel({ roomId }: { roomId: string }) {
  const state = useRoomSlug(roomId);
  const [origin, setOrigin] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [copyMessage, setCopyMessage] = useState('');
  const linkRef = useRef<HTMLInputElement>(null);
  useEffect(() => { setOrigin(window.location.origin); }, []);
  const normalized = normalizeRoomSlug(state.draft);
  const link = state.slug ? `${origin}/r/${state.slug}` : '';

  async function copyLink() {
    if (!link) return;
    try {
      if (!navigator.clipboard) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(link);
      setCopyMessage('Link copied.');
    } catch {
      linkRef.current?.focus();
      linkRef.current?.select();
      setCopyMessage('Select and copy the link manually.');
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!state.ready || state.busy || !normalized) return;
    setConfirmClear(false);
    setCopyMessage('');
    void state.save(normalized);
  }

  return (
    <section className="room-access" aria-labelledby="room-link-title">
      <div className="room-section-heading">
        <div>
          <h3 id="room-link-title">Private room link</h3>
          <p>Choose a short link for existing members. The link does not grant room access.</p>
        </div>
      </div>
      {state.ready ? (
        <>
          {state.slug ? (
            <div className="form-field">
              <label htmlFor="room-slug-link">Member link</label>
              <input id="room-slug-link" ref={linkRef} value={link} readOnly />
              <button className="button-secondary" type="button" disabled={state.busy} onClick={() => void copyLink()}>Copy link</button>
            </div>
          ) : <p className="fine-print">No custom link is set.</p>}
          <form className="room-metadata-form" onSubmit={submit}>
            <div className="form-field">
              <label htmlFor="room-slug-draft">Custom link name</label>
              <input id="room-slug-draft" value={state.draft} maxLength={48} disabled={state.busy}
                autoComplete="off" onChange={(event) => { state.setDraft(event.target.value); setConfirmClear(false); }} />
              <span className="fine-print">Use 3–48 letters, digits, and single hyphens.</span>
              {state.draft && !normalized ? <span className="fine-print" role="status">Enter a valid link name.</span> : null}
            </div>
            <div className="room-metadata-actions">
              <button className="button-primary" type="submit"
                disabled={state.busy || !normalized || normalized === state.slug}>Save link</button>
              {state.slug ? <button className="button-secondary" type="button" disabled={state.busy}
                onClick={() => setConfirmClear(true)}>Clear link</button> : null}
            </div>
          </form>
          {confirmClear && state.slug ? (
            <div>
              <p>Clear the custom link? Existing links will stop working.</p>
              <button className="button-secondary" type="button" disabled={state.busy} onClick={() => {
                setConfirmClear(false); setCopyMessage(''); void state.save(null);
              }}>Confirm clear</button>{' '}
              <button className="button-secondary" type="button" disabled={state.busy} onClick={() => setConfirmClear(false)}>Cancel</button>
            </div>
          ) : null}
        </>
      ) : null}
      {!state.ready && !state.busy ? (
        <button className="button-secondary" type="button" onClick={() => void state.reload()}>Reload room link</button>
      ) : null}
      {state.busy ? <p role="status">Loading or saving room link…</p> : null}
      {state.message ? <p className={`room-access-message${state.failed ? ' is-error' : ''}`}
        role={state.failed ? 'alert' : 'status'}>{state.message}</p> : null}
      {copyMessage ? <p role="status">{copyMessage}</p> : null}
    </section>
  );
}
