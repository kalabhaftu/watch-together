import { useDesktopRoomQueueSuggestions } from './useDesktopRoomQueueSuggestions';
import { DesktopRoomQueueSuggestionForm } from './DesktopRoomQueueSuggestionForm';

import './styles/room-queue-suggestions.css';

export function DesktopRoomQueueSuggestions({ roomId, accountId, isOwner, onApproved }: {
  roomId: string;
  accountId: string;
  isOwner: boolean;
  onApproved(): void;
}) {
  const state = useDesktopRoomQueueSuggestions(roomId, onApproved);
  return (
    <section className="desktop-playback-queue" aria-labelledby="desktop-queue-suggestions-title">
      <div className="desktop-playback-queue-heading">
        <h3 id="desktop-queue-suggestions-title">Queue suggestions</h3>
        <button className="text-button" type="button" onClick={() => void state.refresh()} disabled={state.busy}>Refresh</button>
      </div>
      <p className="desktop-playback-empty-note">{isOwner ? 'Review suggestions and add them to the room queue.' : 'Your suggestions are visible to the room owner.'}</p>
      <DesktopRoomQueueSuggestionForm disabled={state.busy} onCreate={state.create} />
      {state.loading ? <p role="status">Loading suggestions…</p> : state.suggestions.length === 0 ? <p>No suggestions yet.</p> : (
        <ul className="desktop-queue-suggestions-list">
          {state.suggestions.map((suggestion) => (
            <li key={suggestion.id}>
              <strong>{suggestion.title}</strong>
              <span className="desktop-queue-suggestion-url">{suggestion.sourceUrl}</span>
              <span>{suggestion.addedByUserId.toLowerCase() === accountId.toLowerCase() ? 'Suggested by you' : `Member ${suggestion.addedByUserId.slice(0, 8)}`}</span>
              <time dateTime={suggestion.createdAt}>{new Date(suggestion.createdAt).toLocaleString()}</time>
              <div className="desktop-playback-source-actions">
                {isOwner ? <button className="secondary-button" type="button" disabled={state.busy}
                  onClick={() => void state.approve(suggestion)}>Add to queue</button> : null}
                <button className="text-button" type="button" disabled={state.busy}
                  onClick={() => { if (window.confirm('Remove this suggestion?')) void state.remove(suggestion.id); }}>Remove</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {state.error ? <p className="desktop-playback-error" role="alert">{state.error}</p> : null}
      {state.notice ? <p role="status">{state.notice}</p> : null}
    </section>
  );
}
