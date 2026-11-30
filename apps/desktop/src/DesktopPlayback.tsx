import { invoke } from '@tauri-apps/api/core';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';

type PlaybackSnapshot = {
  roomId: string;
  revision: number;
  sourceUrl: string;
  title: string;
  positionMs: number;
  isPlaying: boolean;
  playbackRate: number;
  loop: boolean;
  currentQueueItemId: string | null;
  updatedAt: string;
};

type PlaybackResponse = { playback: PlaybackSnapshot | null; serverTime: string };
type QueueItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  position: number;
  addedAt: string;
  addedByUserId: string;
};
type QueueState = { items: QueueItem[]; revision: number; currentQueueItemId: string | null };
type Command = 'play' | 'pause' | 'seek' | 'rate' | 'loop' | 'load';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readableError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The playback service could not be reached. Try again.';
}

function validMediaUrl(value: string): string | null {
  if (value.length > 2_048) return null;
  try {
    const url = new URL(value.trim());
    if (url.username || url.password || !url.hostname) return null;
    if (url.protocol === 'https:') return url.toString();
    if (import.meta.env.DEV && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function inferTitle(sourceUrl: string): string {
  try {
    const url = new URL(sourceUrl);
    const lastPart = url.pathname.split('/').filter(Boolean).at(-1);
    if (lastPart) {
      const decoded = decodeURIComponent(lastPart).replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[-_]+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim();
      if (decoded) return Array.from(decoded).slice(0, 120).join('');
    }
    return url.hostname;
  } catch {
    return 'Shared media';
  }
}

function hostLabel(sourceUrl: string): string {
  try { return new URL(sourceUrl).hostname; }
  catch { return 'Shared source'; }
}

function expectedPositionSeconds(playback: PlaybackSnapshot, serverOffsetMs: number, nowMs: number): number {
  if (!playback.isPlaying) return playback.positionMs / 1_000;
  const updatedAt = Date.parse(playback.updatedAt);
  if (!Number.isFinite(updatedAt)) return playback.positionMs / 1_000;
  const elapsed = Math.max(0, nowMs + serverOffsetMs - updatedAt) / 1_000;
  return playback.positionMs / 1_000 + elapsed * playback.playbackRate;
}

function synchronizedPosition(playback: PlaybackSnapshot, serverOffsetMs: number, nowMs: number, duration: number): number {
  let target = expectedPositionSeconds(playback, serverOffsetMs, nowMs);
  if (Number.isFinite(duration) && duration > 0) {
    target = playback.loop ? target % duration : Math.min(target, Math.max(0, duration - 0.05));
  }
  return target;
}

function timeLabel(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const remainder = total % 60;
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, '0')}:${String(remainder).padStart(2, '0')}`
    : `${minutes}:${String(remainder).padStart(2, '0')}`;
}

export function DesktopPlayback({ roomId, role }: { roomId: string; role: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const playbackRef = useRef<PlaybackSnapshot | null>(null);
  const refreshInFlightRef = useRef(false);
  const serverOffsetMsRef = useRef(0);
  const pollCountRef = useRef(0);
  const [playback, setPlayback] = useState<PlaybackSnapshot | null>(null);
  const [queue, setQueue] = useState<QueueState | null>(null);
  const [localSource, setLocalSource] = useState<string | null>(null);
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [syncState, setSyncState] = useState<'loading' | 'connected' | 'reconnecting'>('loading');
  const [refreshError, setRefreshError] = useState('');
  const [actionError, setActionError] = useState('');
  const [localMessage, setLocalMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [seekDraft, setSeekDraft] = useState<number | null>(null);
  const [localVolume, setLocalVolume] = useState(1);
  const isOwner = role === 'owner';
  const localPlayerReady = Boolean(playback?.sourceUrl && localSource === playback.sourceUrl);

  const acceptPlayback = useCallback((result: PlaybackResponse, sentAt: number, receivedAt: number) => {
    const serverTime = Date.parse(result.serverTime);
    if (!Number.isFinite(serverTime)) throw new Error('The playback service returned an invalid update.');
    serverOffsetMsRef.current = serverTime - (sentAt + receivedAt) / 2;
    const current = playbackRef.current;
    if (current && (!result.playback || result.playback.revision < current.revision)) return;
    const revisionChanged = current?.revision !== (result.playback?.revision ?? null);
    if (!result.playback) playbackRef.current = null;
    else playbackRef.current = result.playback;
    setPlayback(result.playback);
    if (revisionChanged) setSeekDraft(null);
  }, []);

  const loadPlayback = useCallback(async () => {
    const sentAt = Date.now();
    const result = await invoke<PlaybackResponse>('desktop_get_playback', { roomId });
    const receivedAt = Date.now();
    if (
      typeof result !== 'object' || result === null || typeof result.serverTime !== 'string' ||
      (result.playback !== null && (typeof result.playback !== 'object' || result.playback.roomId.toLowerCase() !== roomId.toLowerCase()))
    ) {
      throw new Error('The playback service returned an unexpected response.');
    }
    acceptPlayback(result, sentAt, receivedAt);
  }, [acceptPlayback, roomId]);

  const loadQueue = useCallback(async () => {
    const result = await invoke<QueueState>('desktop_get_queue', { roomId });
    if (!result || !Array.isArray(result.items) || result.items.length > 100 || !Number.isSafeInteger(result.revision)) {
      throw new Error('The queue service returned an unexpected response.');
    }
    setQueue(result);
  }, [roomId]);

  const refresh = useCallback(async (includeQueue = true, quiet = false) => {
    if (refreshInFlightRef.current) return;
    refreshInFlightRef.current = true;
    if (!quiet) setRefreshError('');
    try {
      await loadPlayback();
      if (includeQueue) await loadQueue();
      setSyncState('connected');
      setRefreshError('');
    } catch (error) {
      setSyncState('reconnecting');
      setRefreshError(readableError(error));
    } finally {
      refreshInFlightRef.current = false;
    }
  }, [loadPlayback, loadQueue]);

  useEffect(() => {
    if (!UUID_PATTERN.test(roomId)) {
      setSyncState('reconnecting');
      setRefreshError('This room identifier is invalid.');
      return;
    }
    void refresh(true);
  }, [refresh, roomId]);

  useEffect(() => {
    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') void refresh(true, true);
    };
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      pollCountRef.current += 1;
      void refresh(pollCountRef.current % 3 === 0, true);
    }, 5_000);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (!playback?.isPlaying || !localPlayerReady || document.visibilityState !== 'visible') return;
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      const current = playbackRef.current;
      if (document.visibilityState !== 'visible' || !video || !current || !current.isPlaying) return;
      const target = synchronizedPosition(current, serverOffsetMsRef.current, Date.now(), video.duration);
      if (Math.abs(video.currentTime - target) > 1.8) video.currentTime = target;
    }, 2_000);
    return () => window.clearInterval(timer);
  }, [playback?.isPlaying, localPlayerReady]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playback || !localPlayerReady) return;
    video.playbackRate = playback.playbackRate;
    video.loop = playback.loop;
    const target = synchronizedPosition(playback, serverOffsetMsRef.current, Date.now(), video.duration);
    if (Math.abs(video.currentTime - target) > 1.8) video.currentTime = target;
    if (!playback.isPlaying) video.pause();
  }, [playback, localPlayerReady]);

  async function sendCommand(command: Command, fields: { sourceUrl?: string; title?: string; positionMs?: number; playbackRate?: number; loopValue?: boolean } = {}): Promise<boolean> {
    if (!playback && command !== 'load') {
      setActionError('Load a source into the room before controlling playback.');
      return false;
    }
    if (busy) return false;
    setBusy(true);
    setActionError('');
    try {
      const sentAt = Date.now();
      const response = await invoke<PlaybackResponse>('desktop_control_playback', {
        roomId,
        command,
        expectedRevision: playbackRef.current?.revision ?? 0,
        sourceUrl: fields.sourceUrl ?? null,
        title: fields.title ?? null,
        positionMs: fields.positionMs ?? null,
        playbackRate: fields.playbackRate ?? null,
        loopValue: fields.loopValue ?? null,
      });
      acceptPlayback(response, sentAt, Date.now());
      return true;
    } catch (error) {
      setActionError(readableError(error));
      if (command === 'play') videoRef.current?.pause();
      void refresh(true, true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  function handleLocalPlay() {
    const video = videoRef.current;
    if (!video) return;
    setLocalMessage('');
    void video.play().catch(() => setLocalMessage('Playback was blocked on this device. Press play again or check the source and device support.'));
  }

  async function onSharedPlay() {
    const video = videoRef.current;
    if (video && localPlayerReady) {
      setLocalMessage('');
      void video.play().catch(() => setLocalMessage('Shared playback started. Press “Play here” to start this device.'));
    }
    await sendCommand('play');
  }

  async function onSharedPause() {
    videoRef.current?.pause();
    const current = playbackRef.current;
    if (!current) return;
    const position = videoRef.current?.currentTime ?? expectedPositionSeconds(current, serverOffsetMsRef.current, Date.now());
    const positionMs = Math.max(0, Math.min(604_800_000, Math.round(position * 1_000)));
    const persisted = await sendCommand('seek', { positionMs });
    if (persisted) await sendCommand('pause');
  }

  function submitSourceForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const sourceUrl = validMediaUrl(sourceUrlInput);
    if (!sourceUrl) {
      setActionError('Use a valid HTTPS media URL. Local HTTP URLs work only in development.');
      return;
    }
    const title = titleInput.trim() || inferTitle(sourceUrl);
    setActionError('');
    void sendCommand('load', { sourceUrl, title }).then((succeeded) => {
      if (succeeded) {
        setSourceUrlInput('');
        setTitleInput('');
      }
    });
  }

  function addQueueFromInput() {
    const sourceUrl = validMediaUrl(sourceUrlInput);
    if (!sourceUrl) {
      setActionError('Use a valid HTTPS media URL. Local HTTP URLs work only in development.');
      return;
    }
    const title = titleInput.trim() || inferTitle(sourceUrl);
    setActionError('');
    void addQueueItem(sourceUrl, title);
  }

  async function addQueueItem(sourceUrl: string, title: string) {
    if (!isOwner || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const result = await invoke<{ item: QueueItem; revision: number }>('desktop_add_queue_item', { roomId, sourceUrl, title });
      if (!result.item || result.item.roomId.toLowerCase() !== roomId.toLowerCase() || !Number.isSafeInteger(result.revision)) {
        throw new Error('The queue service returned an unexpected response.');
      }
      setSourceUrlInput('');
      setTitleInput('');
      await loadQueue();
    } catch (error) {
      setActionError(readableError(error));
      void refresh(true, true);
    } finally {
      setBusy(false);
    }
  }

  async function removeQueueItem(itemId: string) {
    if (!isOwner || !queue || busy) return;
    setBusy(true);
    setActionError('');
    try {
      const next = await invoke<QueueState>('desktop_remove_queue_item', { roomId, itemId, expectedRevision: queue.revision });
      setQueue(next);
      await loadPlayback();
    } catch (error) {
      setActionError(readableError(error));
      void refresh(true, true);
    } finally {
      setBusy(false);
    }
  }

  async function playNext() {
    if (!isOwner || !playback || !queue || busy) return;
    const currentIndex = queue.items.findIndex((item) => item.id === playback.currentQueueItemId);
    if (!queue.items[currentIndex + 1]) return;
    setBusy(true);
    setActionError('');
    try {
      const response = await invoke<PlaybackResponse>('desktop_next_queue_item', {
        roomId,
        expectedRevision: playback.revision,
      });
      acceptPlayback(response, Date.now(), Date.now());
      await loadQueue();
    } catch (error) {
      videoRef.current?.pause();
      setActionError(readableError(error));
      void refresh(true, true);
    } finally {
      setBusy(false);
    }
  }

  async function commitSeek() {
    if (!playback || seekDraft === null) return;
    const target = Math.max(0, Math.min(604_800_000, Math.round(seekDraft * 1_000)));
    if (videoRef.current && localPlayerReady) videoRef.current.currentTime = target / 1_000;
    await sendCommand('seek', { positionMs: target });
  }

  const canPlayNext = Boolean(queue && playback && queue.items[queue.items.findIndex((item) => item.id === playback.currentQueueItemId) + 1]);
  const timelineValue = seekDraft ?? currentTime;

  return (
    <article className="desktop-playback-card" aria-labelledby="desktop-playback-title">
      <header className="desktop-playback-heading">
        <div>
          <p className="eyebrow">Shared playback</p>
          <h2 id="desktop-playback-title">Watch together</h2>
          <p>Shared controls update this room. Each device chooses when to load the shared media source.</p>
        </div>
        <div className={`desktop-playback-status is-${syncState}`} role="status" aria-live="polite">
          <span aria-hidden="true" />{syncState === 'loading' ? 'Connecting' : syncState === 'connected' ? 'Connected' : 'Reconnecting'}
        </div>
      </header>

      <div className="desktop-playback-player">
        {playback?.sourceUrl ? (
          <>
            {localPlayerReady ? (
              <video
                key={playback.sourceUrl}
                ref={videoRef}
                className="desktop-playback-video"
                src={playback.sourceUrl}
                preload="metadata"
                playsInline
                aria-label={playback.title}
                onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
                onLoadedMetadata={(event) => {
                  setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0);
                  setCurrentTime(event.currentTarget.currentTime);
                  event.currentTarget.volume = localVolume;
                }}
                onError={() => setLocalMessage('This source could not be played on this device. Check the link, codec support, and your access to the media.')}
                onEnded={() => {
                  if (!playback.loop && isOwner && playback.currentQueueItemId) void playNext();
                }}
              />
            ) : (
              <div className="desktop-playback-unloaded">
                <span className="playback-icon" aria-hidden="true">▶</span>
                <div>
                  <strong>{playback.title}</strong>
                  <p>{hostLabel(playback.sourceUrl)} · {playback.isPlaying ? 'Playing in the room' : 'Paused in the room'}</p>
                </div>
                <button className="primary-button" type="button" onClick={() => { setLocalMessage(''); setLocalSource(playback.sourceUrl); setCurrentTime(0); setDuration(0); }}>
                  Load on this device
                </button>
              </div>
            )}
            <div className="desktop-local-playback-controls">
              {localPlayerReady && playback.isPlaying ? <button className="secondary-button" type="button" onClick={handleLocalPlay}>Play here</button> : null}
              {localPlayerReady ? (
                <label className="desktop-local-volume">
                  <span>Volume</span>
                  <input aria-label="Local volume" type="range" min="0" max="1" step="0.05" value={localVolume} onChange={(event) => {
                    const next = Number(event.currentTarget.value);
                    setLocalVolume(next);
                    if (videoRef.current) videoRef.current.volume = next;
                  }} />
                </label>
              ) : null}
            </div>
            {localPlayerReady && duration > 0 ? (
              <div className="desktop-playback-timeline">
                <span>{timeLabel(timelineValue)}</span>
                {isOwner ? (
                  <>
                    <input aria-label="Shared playback position" type="range" min="0" max={Math.floor(duration)} step="1" value={Math.min(timelineValue, duration)} onChange={(event) => setSeekDraft(Number(event.currentTarget.value))} disabled={busy} />
                    {seekDraft !== null ? <button className="text-button" type="button" onClick={() => void commitSeek()} disabled={busy}>Seek room</button> : null}
                  </>
                ) : <progress max={duration} value={Math.min(currentTime, duration)} aria-label="Shared playback progress" />}
                <span>{timeLabel(duration)}</span>
              </div>
            ) : null}
            <p className="desktop-media-note">Media loads directly from its shared URL on this device. Format and codec support depend on the source and device; protected content keeps its platform restrictions.</p>
          </>
        ) : (
          <div className="desktop-playback-unloaded desktop-playback-empty">
            <span className="playback-icon" aria-hidden="true">▶</span>
            <div><strong>No media loaded</strong><p>The room owner can share an HTTPS media URL below.</p></div>
          </div>
        )}
      </div>

      {playback ? (
        <div className="desktop-playback-controls">
          {isOwner ? (
            <>
              <button className="primary-button" type="button" onClick={() => void (playback.isPlaying ? onSharedPause() : onSharedPlay())} disabled={busy}>
                {busy ? 'Updating…' : playback.isPlaying ? 'Pause room' : 'Play room'}
              </button>
              <label className="desktop-playback-rate">Speed
                <select value={playback.playbackRate} onChange={(event) => void sendCommand('rate', { playbackRate: Number(event.currentTarget.value) })} disabled={busy}>
                  {[0.5, 0.75, 1, 1.25, 1.5, 2].map((rate) => <option key={rate} value={rate}>{rate}×</option>)}
                </select>
              </label>
              <label className="desktop-playback-loop"><input type="checkbox" checked={playback.loop} onChange={(event) => void sendCommand('loop', { loopValue: event.currentTarget.checked })} disabled={busy} /> Loop room media</label>
            </>
          ) : (
            <p className="desktop-playback-member-note">The room owner controls shared playback. You can load the source and adjust volume on this device.</p>
          )}
        </div>
      ) : null}

      {actionError ? <p className="desktop-playback-error" role="alert">{actionError}</p> : null}

      {refreshError ? (
        <div className="desktop-playback-error-row" role="alert"><span>{refreshError}</span><button className="text-button" type="button" onClick={() => void refresh(true)}>Retry</button></div>
      ) : null}

      {isOwner ? (
        <>
      <form className="desktop-playback-source-form" onSubmit={submitSourceForm}>
            <div><p className="eyebrow">Share a source</p><h3>Load media in the room</h3><p>Its URL and title become visible to room members. The API stores the link but does not fetch the media.</p></div>
            <label>HTTPS media URL<input type="url" maxLength={2_048} required value={sourceUrlInput} onChange={(event) => setSourceUrlInput(event.currentTarget.value)} placeholder="https://example.com/video.mp4" autoComplete="off" /></label>
            <label>Title <span>(optional)</span><input maxLength={120} value={titleInput} onChange={(event) => setTitleInput(event.currentTarget.value)} placeholder="A title for everyone" /></label>
            <div className="desktop-playback-source-actions">
              <button className="primary-button" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Load for room'}</button>
              <button className="secondary-button" type="button" disabled={busy || !queue || queue.items.length >= 100} onClick={addQueueFromInput}>Add to queue</button>
            </div>
          </form>
          {queue ? (
            <section className="desktop-playback-queue" aria-labelledby="desktop-queue-title">
              <div className="desktop-playback-queue-heading"><div><p className="eyebrow">Up next</p><h3 id="desktop-queue-title">Room queue <span>{queue.items.length}</span></h3></div><button className="secondary-button" type="button" onClick={() => void playNext()} disabled={busy || !canPlayNext}>{busy ? 'Updating…' : 'Play next'}</button></div>
              {queue.items.length ? (
                <ol>
                  {queue.items.map((item) => (
                    <li key={item.id} className={item.id === playback?.currentQueueItemId ? 'is-current' : ''}>
                      <span className="desktop-queue-number">{item.position + 1}</span>
                      <span className="desktop-queue-copy"><strong>{item.title}</strong><small>{hostLabel(item.sourceUrl)}{item.id === playback?.currentQueueItemId ? ' · Current' : ''}</small></span>
                      <button className="text-button" type="button" onClick={() => void removeQueueItem(item.id)} disabled={busy} aria-label={`Remove ${item.title} from queue`}>Remove</button>
                    </li>
                  ))}
                </ol>
              ) : <p className="desktop-playback-empty-note">The queue is empty.</p>}
            </section>
          ) : null}
        </>
      ) : queue ? (
        <section className="desktop-playback-queue" aria-labelledby="desktop-queue-title">
          <div className="desktop-playback-queue-heading"><div><p className="eyebrow">Up next</p><h3 id="desktop-queue-title">Room queue <span>{queue.items.length}</span></h3></div></div>
          {queue.items.length ? <ol>{queue.items.map((item) => <li key={item.id}><span className="desktop-queue-number">{item.position + 1}</span><span className="desktop-queue-copy"><strong>{item.title}</strong><small>{hostLabel(item.sourceUrl)}{item.id === playback?.currentQueueItemId ? ' · Current' : ''}</small></span></li>)}</ol> : <p className="desktop-playback-empty-note">The queue is empty.</p>}
        </section>
      ) : null}

      {localMessage ? <p className="desktop-playback-local-note" role="status" aria-live="polite">{localMessage}</p> : null}
      <p className="desktop-playback-sync-note">Playback syncs while this room is open and the desktop app is visible. Updates pause when the app is hidden.</p>
    </article>
  );
}
