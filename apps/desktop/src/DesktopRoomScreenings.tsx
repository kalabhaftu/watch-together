import { DesktopRoomScreeningCreateForm } from './DesktopRoomScreeningCreateForm';
import { DesktopRoomScreeningItem } from './DesktopRoomScreeningItem';
import { useDesktopRoomScreenings } from './useDesktopRoomScreenings';

export function DesktopRoomScreenings({ roomId, owner }: { roomId: string; owner: boolean }) {
  const state = useDesktopRoomScreenings(roomId);
  return (
    <article className="room-settings-card">
      <div className="card-heading">
        <h2>Screenings</h2>
        <button className="text-button" type="button" disabled={state.loading || state.busy}
          onClick={() => void state.refresh()}>Refresh</button>
      </div>
      {state.error && <p className="room-settings-feedback room-settings-feedback-error" role="alert">{state.error}</p>}
      {state.notice && <p className="room-settings-feedback" role="status">{state.notice}</p>}
      {owner && <DesktopRoomScreeningCreateForm disabled={state.busy} onCreate={state.create} onCheck={state.checkCreate} />}
      {state.loading && state.items.length === 0 ? <p role="status">Loading screenings…</p> : null}
      {!state.loading && !state.error && state.items.length === 0 ? <p className="field-hint">No upcoming screenings.</p> : null}
      {state.items.length > 0 ? (
        <ul aria-label="Upcoming screenings">
          {state.items.map((screening) => <DesktopRoomScreeningItem key={screening.id} screening={screening}
            owner={owner} busy={state.busy} onRespond={state.respond} onCancel={state.cancel} />)}
        </ul>
      ) : null}
    </article>
  );
}
