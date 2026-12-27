import { useState } from 'react';
import { MAX_ROOM_MEDIA_PICKS, type RoomMediaPickItem } from '../../../packages/contracts/room-media-picks';
import type { DesktopRoomMediaPicksState } from './useDesktopRoomMediaPicks';

export function DesktopRoomMediaPicksEditor({ state }: { state: DesktopRoomMediaPicksState }) {
  const [chosen, setChosen] = useState('');
  const available = (state.options ?? []).filter((item) => !state.selection.includes(item.id));
  const byId = new Map<string, RoomMediaPickItem>([...(state.picks?.items ?? []), ...(state.options ?? [])].map((item) => [item.id, item]));
  const disabled = state.busy || state.loading || state.needsReload;
  return <section className="room-settings-form" aria-label="Edit room picks">
    <h3>Edit published picks</h3>
    <p className="field-hint">Select up to {MAX_ROOM_MEDIA_PICKS} titles from the room watchlist and arrange their order.</p>
    <label className="field-label">Add from watchlist
      <select value={available.some((item) => item.id === chosen) ? chosen : ''} disabled={disabled || state.selection.length >= MAX_ROOM_MEDIA_PICKS || !available.length}
        onChange={(event) => setChosen(event.currentTarget.value)}>
        <option value="">Choose a title</option>
        {available.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
      </select>
    </label>
    <button className="secondary-button" type="button" disabled={disabled || !available.some((item) => item.id === chosen) || state.selection.length >= MAX_ROOM_MEDIA_PICKS}
      onClick={() => { state.add(chosen); setChosen(''); }}>Add pick</button>
    <ol className="desktop-room-picks-order">{state.selection.map((id, index) => <li key={id}>
      <span>{byId.get(id)?.title ?? 'Unavailable title'}</span>
      <button className="text-button" type="button" disabled={disabled || index === 0} onClick={() => state.move(id, -1)} aria-label={`Move ${byId.get(id)?.title ?? 'pick'} up`}>Up</button>{' '}
      <button className="text-button" type="button" disabled={disabled || index === state.selection.length - 1} onClick={() => state.move(id, 1)} aria-label={`Move ${byId.get(id)?.title ?? 'pick'} down`}>Down</button>{' '}
      <button className="text-button" type="button" disabled={disabled} onClick={() => state.remove(id)} aria-label={`Remove ${byId.get(id)?.title ?? 'pick'}`}>Remove</button>
    </li>)}</ol>
    <button className="secondary-button full-width" type="button" disabled={disabled || !state.dirty} onClick={() => void state.save()}>
      {state.busy ? 'Saving…' : 'Save picks'}
    </button>
  </section>;
}
