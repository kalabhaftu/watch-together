import { useEffect, useId, useState, type FormEvent } from 'react';
import { normalizeRoomTitleColor } from '../../../packages/contracts/room-title-color';
import type { DesktopRoomTitleColorState } from './useDesktopRoomTitleColor';

export function DesktopRoomTitleColor({ state }: { state: DesktopRoomTitleColorState }) {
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
    <article className="room-settings-card">
      <div className="card-heading"><div><h2>Room title color</h2></div></div>
      <p className="field-hint">Choose a title color or restore the default. Dark colors are lightened for readability.</p>
      {state.snapshot ? (
        <form className="room-settings-form" onSubmit={submit}>
          <label className="field-label" htmlFor={id}>Choose a color</label>
          <input id={id} type="color" value={draft} disabled={state.busy} onChange={(event) => setDraft(event.currentTarget.value)} />
          <button className="secondary-button full-width" type="submit" disabled={state.busy || !normalized || normalized === color}>Save color</button>
          <button className="secondary-button full-width" type="button" disabled={state.busy || color === null} onClick={() => void state.save(null)}>Restore default</button>
        </form>
      ) : state.busy ? <p role="status">Loading room title color…</p> : (
        <button className="secondary-button full-width" type="button" onClick={() => void state.reload()}>Reload title color</button>
      )}
      {state.message && <p className={`room-settings-feedback${state.failed ? ' room-settings-feedback-error' : ''}`}
        role={state.failed ? 'alert' : 'status'}>{state.message}</p>}
    </article>
  );
}
