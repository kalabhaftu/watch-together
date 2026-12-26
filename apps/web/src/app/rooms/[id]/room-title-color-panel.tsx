'use client';

import { useEffect, useId, useState, type FormEvent } from 'react';
import { normalizeRoomTitleColor } from '../../../../../../packages/contracts/room-title-color';
import type { RoomTitleColorState } from './use-room-title-color';

export function RoomTitleColorPanel({ state }: { state: RoomTitleColorState }) {
  const id = useId();
  const color = state.snapshot?.color ?? null;
  const [draft, setDraft] = useState(color ?? '#FFFFFF');
  const normalized = normalizeRoomTitleColor(draft);

  useEffect(() => { setDraft(color ?? '#FFFFFF'); }, [color]);

  if (state.snapshot && !state.snapshot.canManage) return null;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (normalized && !state.busy) void state.save(normalized);
  }

  return (
    <section className="room-access" aria-labelledby={`${id}-title`}>
      <div className="room-section-heading">
        <div>
          <h3 id={`${id}-title`}>Room title color</h3>
          <p>Choose a title color or restore the default. Dark colors are lightened for readability.</p>
        </div>
      </div>
      {state.snapshot ? (
        <form className="room-metadata-form" onSubmit={submit}>
          <div className="form-field">
            <label htmlFor={`${id}-picker`}>Choose a color</label>
            <input id={`${id}-picker`} type="color" value={(normalized ?? '#FFFFFF').toLowerCase()}
              disabled={state.busy} onChange={(event) => setDraft(event.currentTarget.value.toUpperCase())} />
          </div>
          <div className="form-field">
            <label htmlFor={`${id}-hex`}>Hex color</label>
            <input id={`${id}-hex`} value={draft} maxLength={7} autoComplete="off" spellCheck={false}
              disabled={state.busy} onChange={(event) => setDraft(event.currentTarget.value)} />
            {!normalized && <span className="fine-print">Enter a color such as #FFFFFF.</span>}
          </div>
          <div className="room-metadata-actions">
            <button className="button-primary" type="submit"
              disabled={state.busy || !normalized || normalized === color}>Save color</button>
            <button className="button-secondary" type="button" disabled={state.busy || color === null}
              onClick={() => void state.save(null)}>Restore default</button>
          </div>
        </form>
      ) : state.busy ? <p role="status">Loading room title color…</p> : (
        <button className="button-secondary" type="button" onClick={() => void state.reload()}>Reload title color</button>
      )}
      {state.message && <p className={`room-access-message${state.failed ? ' is-error' : ''}`}
        role={state.failed ? 'alert' : 'status'}>{state.message}</p>}
    </section>
  );
}
