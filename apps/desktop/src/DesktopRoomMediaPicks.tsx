import { isExternalQueueSourceUrl } from '../../../packages/contracts/external-queue-source';
import { DesktopRoomMediaPicksEditor } from './DesktopRoomMediaPicksEditor';
import { useDesktopRoomMediaPicks } from './useDesktopRoomMediaPicks';
import './styles/room-media-picks.css';

export function DesktopRoomMediaPicks({ roomId }: { roomId: string }) {
  const state = useDesktopRoomMediaPicks(roomId);
  return <article className="room-settings-card desktop-room-media-picks" aria-label="Room media picks">
    <div className="card-heading"><div><h2>Room media picks</h2></div></div>
    <p className="field-hint">Published titles are available to everyone in the room.</p>
    <button className="secondary-button full-width" type="button" disabled={state.busy || state.loading} onClick={() => void state.reload()}>
      {state.dirty ? 'Discard edits and reload' : 'Reload picks'}
    </button>
    {state.loading && <p role="status">Loading room picks…</p>}
    {state.error && <p className="room-settings-feedback room-settings-feedback-error" role="alert">{state.error}</p>}
    {state.notice && <p className="room-settings-feedback" role="status">{state.notice}</p>}
    {state.picks && <>
      {state.picks.items.length ? <ul className="desktop-room-picks-list">{state.picks.items.map((item) => <li key={item.id}>
        <span>{item.title}</span>{' '}
        <button className="text-button" type="button" disabled={state.busy || !isExternalQueueSourceUrl(item.sourceUrl, import.meta.env.DEV)}
          onClick={() => void state.usePick(item)}>{state.picks?.canManage ? 'Add to queue' : 'Suggest to queue'}</button>
      </li>)}</ul> : <p className="field-hint">No published picks yet.</p>}
      {state.picks.canManage && state.options && <DesktopRoomMediaPicksEditor state={state} />}
    </>}
  </article>;
}
