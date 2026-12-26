import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { DiscoveryDetail, DiscoveryItem } from '../../../packages/contracts/discovery';
import { catalogRoomName } from '../../../packages/contracts/discovery';
import type { RoomDetail } from './desktop-contracts';
import {
  openDiscoveryCatalog,
  openDiscoveryTrailer,
  saveDiscoveryToPersonalWatchlist,
  saveDiscoveryToRoomWatchlist,
} from './desktop-discovery-save-client';

type DesktopDiscoveryDetailProps = {
  selected: DiscoveryItem | null;
  detail: DiscoveryDetail | null;
  state: 'idle' | 'loading' | 'ready' | 'disabled' | 'error';
  error: string;
  selectedRoom: RoomDetail | null;
  onRetry(): void;
  onBack(): void;
  onOpenRooms(): void;
  onCreateRoom(name: string): void;
};

function formatDate(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime())) return null;
  return new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }).format(date);
}

function formatRuntime(value: number | null): string | null {
  if (!value) return null;
  const hours = Math.floor(value / 60);
  const minutes = value % 60;
  return hours ? `${hours} hr${hours === 1 ? '' : 's'}${minutes ? ` ${minutes} min` : ''}` : `${minutes} min`;
}

function readableActionError(error: unknown): string {
  if (typeof error === 'string' && error.trim()) return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The watchlist action could not be completed. Try again.';
}

export function DesktopDiscoveryDetail({
  selected,
  detail,
  state,
  error,
  selectedRoom,
  onRetry,
  onBack,
  onOpenRooms,
  onCreateRoom,
}: DesktopDiscoveryDetailProps) {
  const [busyAction, setBusyAction] = useState<'personal' | 'room' | 'catalog' | 'trailer' | null>(null);
  const [savedPersonal, setSavedPersonal] = useState(false);
  const [savedRoom, setSavedRoom] = useState(false);
  const [actionError, setActionError] = useState('');
  const [feedback, setFeedback] = useState('');
  const selectedKey = selected ? `${selected.mediaType}:${selected.id}` : null;
  const selectedKeyRef = useRef(selectedKey);

  useLayoutEffect(() => {
    selectedKeyRef.current = selectedKey;
  }, [selectedKey]);

  useEffect(() => {
    setSavedPersonal(false);
    setSavedRoom(false);
    setActionError('');
    setFeedback('');
    setBusyAction(null);
  }, [selectedKey]);

  async function runAction(kind: 'personal' | 'room' | 'catalog' | 'trailer') {
    if (!selected || busyAction) return;
    const actionSelectionKey = selectedKey;
    setBusyAction(kind);
    setActionError('');
    setFeedback('');
    try {
      if (kind === 'personal') {
        await saveDiscoveryToPersonalWatchlist(selected);
        if (selectedKeyRef.current !== actionSelectionKey) return;
        setSavedPersonal(true);
        setFeedback('Saved the TMDB catalog link to your personal watchlist. It contains metadata only and is not playable.');
      } else if (kind === 'room') {
        if (!selectedRoom) return;
        await saveDiscoveryToRoomWatchlist(selectedRoom.id, selected);
        if (selectedKeyRef.current !== actionSelectionKey) return;
        setSavedRoom(true);
        setFeedback(`Saved the TMDB catalog link to ${selectedRoom.name}’s shared watchlist. It is metadata only and cannot be queued for playback.`);
      } else if (kind === 'catalog') {
        await openDiscoveryCatalog(selected);
        if (selectedKeyRef.current !== actionSelectionKey) return;
        setFeedback('Opened the TMDB catalog page in your system browser.');
      } else if (detail?.trailer) {
        await openDiscoveryTrailer(detail.trailer.key);
        if (selectedKeyRef.current !== actionSelectionKey) return;
        setFeedback('Opened the official trailer in your system browser.');
      }
    } catch (cause) {
      if (selectedKeyRef.current === actionSelectionKey) setActionError(readableActionError(cause));
    } finally {
      if (selectedKeyRef.current === actionSelectionKey) setBusyAction(null);
    }
  }

  if (!selected) {
    return null;
  }

  const date = formatDate(detail?.releaseDate ?? selected.releaseDate);
  const runtime = detail ? formatRuntime(detail.runtimeMinutes ?? detail.episodeRuntimeMinutes) : null;
  const rating = detail?.rating ?? selected.rating;

  return (
    <aside className="desktop-discovery-detail-panel" aria-labelledby="desktop-discovery-detail-title" aria-live="polite" aria-busy={state === 'loading'}>
      <div className="desktop-discovery-detail-heading">
        <button className="text-button desktop-discovery-back" type="button" onClick={onBack}>Back to results</button>
        <span className="desktop-discovery-type">{selected.mediaType === 'movie' ? 'Movie' : 'TV show'}</span>
      </div>
      {detail?.backdropUrl ? <img className="desktop-discovery-backdrop" src={detail.backdropUrl} alt="" loading="lazy" decoding="async" /> : null}
      <div className="desktop-discovery-detail-content">
        {detail?.posterUrl ? <img className="desktop-discovery-detail-poster" src={detail.posterUrl} alt={`Poster for ${detail.title}`} loading="lazy" decoding="async" /> : null}
        <div className="desktop-discovery-detail-title-group">
          <h2 id="desktop-discovery-detail-title">{detail?.title ?? selected.title}</h2>
          <p className="desktop-discovery-detail-meta">
            {[date, rating !== null ? `TMDB ${rating.toFixed(1)}/10` : null, runtime, detail?.seasons ? `${detail.seasons} season${detail.seasons === 1 ? '' : 's'}` : null]
              .filter(Boolean).join(' · ') || 'Catalog details'}
          </p>
        </div>
      </div>

      {state === 'loading' ? <p className="desktop-discovery-state" role="status">Loading title details…</p> : null}
      {state === 'disabled' ? <p className="desktop-discovery-state" role="status">The provider did not return details for this title.</p> : null}
      {state === 'error' ? (
        <div className="desktop-discovery-state-card" role="alert">
          <p>{error || 'These details could not be loaded.'}</p>
          <button className="secondary-button" type="button" onClick={onRetry}>Try again</button>
        </div>
      ) : null}
      {detail ? (
        <>
          {detail.overview ? <p className="desktop-discovery-overview">{detail.overview}</p> : <p className="desktop-discovery-state">No overview is available.</p>}
          {detail.genres.length > 0 ? (
            <ul className="desktop-discovery-genres" aria-label="Genres">
              {detail.genres.map((genre) => <li key={genre.id}>{genre.name}</li>)}
            </ul>
          ) : null}
          {detail.cast.length > 0 ? (
            <section className="desktop-discovery-cast" aria-labelledby="desktop-discovery-cast-title">
              <h3 id="desktop-discovery-cast-title">Cast</h3>
              <ul>
                {detail.cast.map((member) => (
                  <li key={member.id}>
                    {member.profileUrl ? <img src={member.profileUrl} alt="" loading="lazy" decoding="async" /> : <span className="desktop-discovery-cast-placeholder" aria-hidden="true">{member.name.slice(0, 1)}</span>}
                    <span><strong>{member.name}</strong>{member.character ? <small>{member.character}</small> : null}</span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : null}

      <div className="desktop-discovery-actions">
        <button className="secondary-button" type="button" disabled={busyAction !== null}
          onClick={() => onCreateRoom(catalogRoomName(selected.title))}>Create a room for this title</button>
        <button className="primary-button" type="button" onClick={() => void runAction('personal')} disabled={busyAction !== null || savedPersonal}>
          {savedPersonal ? 'Saved to my watchlist' : busyAction === 'personal' ? 'Saving…' : 'Save to my watchlist'}
        </button>
        {selectedRoom ? (
          <button className="secondary-button" type="button" onClick={() => void runAction('room')} disabled={busyAction !== null || savedRoom}>
            {savedRoom ? 'Saved to room watchlist' : busyAction === 'room' ? 'Saving…' : `Save to ${selectedRoom.name}`}
          </button>
        ) : (
          <button className="secondary-button" type="button" onClick={onOpenRooms} disabled={busyAction !== null}>Choose a room</button>
        )}
        <button className="secondary-button" type="button" onClick={() => void runAction('catalog')} disabled={busyAction !== null}>
          {busyAction === 'catalog' ? 'Opening…' : 'Open TMDB page'}
        </button>
        {detail?.trailer ? (
          <button className="secondary-button" type="button" onClick={() => void runAction('trailer')} disabled={busyAction !== null}>
            {busyAction === 'trailer' ? 'Opening…' : 'Open official trailer'}
          </button>
        ) : null}
      </div>
      <p className="desktop-discovery-room-hint">Add your own playable video link when creating the room.</p>
      {!selectedRoom ? <p className="desktop-discovery-room-hint">Select a room first to add this catalog link to a shared watchlist.</p> : null}
      {actionError ? <p className="desktop-discovery-error" role="alert">{actionError}</p> : null}
      {feedback ? <p className="desktop-discovery-feedback" role="status" aria-live="polite">{feedback}</p> : null}
      <p className="desktop-discovery-nonplayable">TMDB metadata, posters, and catalog pages are not playable content.</p>
    </aside>
  );
}
