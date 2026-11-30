'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { PlaybackPlayerView } from './playback-player-view';
import { PlaybackQueuePanel } from './playback-queue-panel';
import {
  readPlaybackResponse,
  readQueueItemResponse,
  readRoomQueue,
  roomRequest,
  RoomRequestError,
  type PlaybackResponse,
  type PlaybackSnapshot,
  type RoomQueue,
} from '../../rooms-client';

type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'paused' | 'fallback';
type LoadState = 'loading' | 'ready' | 'signed-out' | 'no-access' | 'unavailable';
type Command =
  | { command: 'load'; sourceUrl: string; title: string }
  | { command: 'play' | 'pause' }
  | { command: 'seek'; positionMs: number }
  | { command: 'rate'; playbackRate: number }
  | { command: 'loop'; loop: boolean };

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function mediaUrl(value: string): string | null {
  if (value.length > 2_048) return null;
  try {
    const url = new URL(value.trim());
    if (url.username || url.password) return null;
    if (url.protocol === 'https:' && url.hostname) return url.toString();
    if (
      process.env.NODE_ENV === 'development' &&
      url.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    ) {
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
    const tail = url.pathname.split('/').filter(Boolean).at(-1);
    if (tail) {
      const decoded = decodeURIComponent(tail).replace(/\.[a-z0-9]{1,8}$/i, '').trim();
      if (decoded) return decoded.slice(0, 120);
    }
    return url.hostname;
  } catch {
    return 'Media';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function serverTimeFromEvent(data: unknown): number | null {
  if (!isRecord(data) || typeof data.serverTime !== 'string') return null;
  const parsed = Date.parse(data.serverTime);
  return Number.isFinite(parsed) ? parsed : null;
}

function expectedPositionSeconds(snapshot: PlaybackSnapshot, serverOffsetMs: number, nowMs: number): number {
  const base = snapshot.positionMs / 1_000;
  if (!snapshot.isPlaying) return base;
  const updatedAtMs = Date.parse(snapshot.updatedAt);
  if (!Number.isFinite(updatedAtMs)) return base;
  const elapsed = Math.max(0, nowMs + serverOffsetMs - updatedAtMs) / 1_000;
  return base + elapsed * snapshot.playbackRate;
}

function messageFor(error: unknown, fallback: string): string {
  return error instanceof RoomRequestError ? error.message : fallback;
}

function readEventData(event: Event): unknown | null {
  if (!(event instanceof MessageEvent) || typeof event.data !== 'string' || event.data.length > 1024 * 1024) return null;
  try {
    return JSON.parse(event.data) as unknown;
  } catch {
    return null;
  }
}

export function PlaybackPanel({ roomId, role }: { roomId: string; role: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const playbackRef = useRef<PlaybackSnapshot | null>(null);
  const queueRef = useRef<RoomQueue | null>(null);
  const serverOffsetRef = useRef(0);
  const selectedItemRef = useRef('');
  const eventSourceRef = useRef<EventSource | null>(null);
  const streamDisabledRef = useRef(false);
  const openStreamRef = useRef<() => void>(() => {});
  const refreshInFlightRef = useRef(false);
  const refreshPendingRef = useRef(false);
  const localMediaPermissionRef = useRef<string | null>(null);
  const sharedSourceRef = useRef<string | null>(null);
  const lastTimeDisplayRef = useRef(0);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [playback, setPlayback] = useState<PlaybackSnapshot | null>(null);
  const [queue, setQueue] = useState<RoomQueue | null>(null);
  const [connection, setConnection] = useState<ConnectionState>('connecting');
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [localSourceLoaded, setLocalSourceLoaded] = useState(false);
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [selectedItemId, setSelectedItemId] = useState('');
  const [rateInput, setRateInput] = useState('1');
  const [message, setMessage] = useState('');
  const [localMessage, setLocalMessage] = useState('');
  const [busy, setBusy] = useState(false);

  const isOwner = role === 'owner';

  const acceptPlayback = useCallback((result: PlaybackResponse, receivedAt = Date.now()) => {
    serverOffsetRef.current = Date.parse(result.serverTime) - receivedAt;
    const next = result.playback;
    const current = playbackRef.current;
    if (current && next && current.revision > next.revision) return;
    playbackRef.current = next;
    setPlayback(next);
    setRateInput(String(next?.playbackRate ?? 1));
  }, []);

  const acceptQueue = useCallback((next: RoomQueue) => {
    const current = queueRef.current;
    if (current && current.revision > next.revision) return;
    queueRef.current = next;
    setQueue(next);
    if (!selectedItemRef.current && next.items.length > 0) {
      selectedItemRef.current = next.items[0]!.id;
      setSelectedItemId(next.items[0]!.id);
    }
  }, []);

  useEffect(() => { selectedItemRef.current = selectedItemId; }, [selectedItemId]);

  useEffect(() => {
    const source = playback?.sourceUrl ?? null;
    if (source === sharedSourceRef.current) return;
    sharedSourceRef.current = source;
    const accepted = Boolean(source && localMediaPermissionRef.current === source);
    if (!accepted) localMediaPermissionRef.current = null;
    setLocalSourceLoaded(accepted);
    setLocalMessage('');
  }, [playback?.sourceUrl]);

  const loadPlayback = useCallback(async () => {
    const sentAt = Date.now();
    const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/playback`, 'GET');
    const receivedAt = Date.now();
    const parsed = readPlaybackResponse(result, roomId);
    if (!parsed) throw new RoomRequestError('The playback service returned an unexpected response.', 502);
    acceptPlayback(parsed, sentAt + (receivedAt - sentAt) / 2);
  }, [acceptPlayback, roomId]);

  const loadQueue = useCallback(async () => {
    const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue`, 'GET');
    const parsed = readRoomQueue(result, roomId);
    if (!parsed) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
    acceptQueue(parsed);
  }, [acceptQueue, roomId]);

  const refresh = useCallback(async () => {
    if (streamDisabledRef.current) return;
    if (refreshInFlightRef.current) {
      refreshPendingRef.current = true;
      return;
    }
    refreshInFlightRef.current = true;
    setMessage('');
    try {
      const results = await Promise.allSettled([loadPlayback(), loadQueue()]);
      if (streamDisabledRef.current) return;
      const failures = results.filter((result): result is PromiseRejectedResult => result.status === 'rejected');
      const failure = failures.find((result) => result.reason instanceof RoomRequestError && result.reason.status === 401)
        ?? failures.find((result) => result.reason instanceof RoomRequestError && result.reason.status === 404)
        ?? failures[0];
      if (failure) {
        if (failure.reason instanceof RoomRequestError && failure.reason.status === 401) {
          streamDisabledRef.current = true;
          refreshPendingRef.current = false;
          eventSourceRef.current?.close();
          eventSourceRef.current = null;
          setLoadState('signed-out');
          return;
        }
        if (failure.reason instanceof RoomRequestError && failure.reason.status === 404) {
          streamDisabledRef.current = true;
          refreshPendingRef.current = false;
          eventSourceRef.current?.close();
          eventSourceRef.current = null;
          setLoadState('no-access');
          setMessage('Your access to this room has ended.');
          return;
        }
        setLoadState('unavailable');
        setMessage(messageFor(failure.reason, 'Could not load room playback.'));
        return;
      }
      setLoadState('ready');
      openStreamRef.current();
    } finally {
      refreshInFlightRef.current = false;
      if (refreshPendingRef.current && !streamDisabledRef.current) {
        refreshPendingRef.current = false;
        queueMicrotask(() => { void refresh(); });
      } else {
        refreshPendingRef.current = false;
      }
    }
  }, [loadPlayback, loadQueue]);

  useEffect(() => {
    if (!UUID_PATTERN.test(roomId)) {
      setLoadState('unavailable');
      setMessage('This room link is invalid.');
      return;
    }
    void refresh();
    let disposed = false;
    let events: EventSource | null = null;

    const closeEvents = () => {
      const current = eventSourceRef.current;
      events = null;
      current?.close();
      if (eventSourceRef.current === current) eventSourceRef.current = null;
    };

    const openEvents = () => {
      if (disposed || streamDisabledRef.current || document.visibilityState !== 'visible' || eventSourceRef.current) return;
      if (typeof EventSource === 'undefined') {
        setConnection('fallback');
        return;
      }
      try {
        events = new EventSource(`/api/rooms/${encodeURIComponent(roomId)}/playback/events`, { withCredentials: true });
      } catch {
        setConnection('fallback');
        return;
      }
      eventSourceRef.current = events;
      const current = events;
      current.onopen = () => {
        if (disposed || eventSourceRef.current !== current) return;
        setConnection('connected');
      };
      current.onerror = () => {
        if (!disposed && eventSourceRef.current === current) setConnection('reconnecting');
      };
      current.addEventListener('snapshot', (event) => {
        const payload = readEventData(event);
        const parsed = readPlaybackResponse(payload, roomId);
        if (parsed) acceptPlayback(parsed);
      });
      current.addEventListener('queue', (event) => {
        const parsed = readRoomQueue(readEventData(event), roomId);
        if (parsed) acceptQueue(parsed);
      });
      current.addEventListener('heartbeat', (event) => {
        const serverTime = serverTimeFromEvent(readEventData(event));
        if (serverTime !== null) serverOffsetRef.current = serverTime - Date.now();
      });
      current.addEventListener('access-revoked', () => {
        if (eventSourceRef.current !== current) return;
        streamDisabledRef.current = true;
        refreshPendingRef.current = false;
        closeEvents();
        setLoadState('no-access');
        setMessage('Your access to this room has ended.');
      });
    };

    openStreamRef.current = openEvents;
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setConnection('connecting');
        openEvents();
        if (!streamDisabledRef.current) void refresh();
      } else {
        closeEvents();
        setConnection('paused');
      }
    };

    openEvents();
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !streamDisabledRef.current) void refresh();
    }, 30_000);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      disposed = true;
      openStreamRef.current = () => {};
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      closeEvents();
    };
  }, [acceptPlayback, acceptQueue, refresh, roomId]);

  const synchronizeLocalPlayer = useCallback(() => {
    const video = videoRef.current;
    const snapshot = playbackRef.current;
    if (!localSourceLoaded || !video || !snapshot?.sourceUrl || video.readyState < HTMLMediaElement.HAVE_METADATA) return;

    let target = expectedPositionSeconds(snapshot, serverOffsetRef.current, Date.now());
    if (snapshot.loop && Number.isFinite(video.duration) && video.duration > 0) target %= video.duration;
    if (Number.isFinite(video.duration) && video.duration > 0) target = Math.min(target, Math.max(0, video.duration - 0.05));

    const drift = target - video.currentTime;
    if (Math.abs(drift) > 1.25) {
      try { video.currentTime = target; } catch { /* Browser metadata may be changing. */ }
      video.playbackRate = snapshot.playbackRate;
    } else if (Math.abs(drift) > 0.15) {
      const correction = Math.sign(drift) * Math.min(0.08, Math.abs(drift) * 0.04);
      video.playbackRate = Math.max(0.25, Math.min(2, snapshot.playbackRate + correction));
    } else {
      video.playbackRate = snapshot.playbackRate;
    }
    video.loop = snapshot.loop;

    if (snapshot.isPlaying && video.paused) {
      void video.play().then(() => setLocalMessage('')).catch(() => {
        setLocalMessage('Your browser blocked automatic playback. Press “Play on this device” to start the synchronized video.');
      });
    } else if (!snapshot.isPlaying && !video.paused) {
      video.pause();
    }
  }, [localSourceLoaded]);

  useEffect(() => {
    const syncWhenVisible = () => {
      if (document.visibilityState === 'visible') synchronizeLocalPlayer();
    };
    const timer = window.setInterval(syncWhenVisible, 1_500);
    syncWhenVisible();
    document.addEventListener('visibilitychange', syncWhenVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', syncWhenVisible);
    };
  }, [synchronizeLocalPlayer, localSourceLoaded, playback?.revision, playback?.sourceUrl, playback?.isPlaying, playback?.positionMs, playback?.playbackRate, playback?.loop]);

  async function runCommand(command: Command) {
    if (!isOwner || busy) return false;
    setBusy(true);
    setMessage('');
    const expectedRevision = playbackRef.current?.revision ?? 0;
    try {
      const result = await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/playback/command`,
        'POST',
        { expectedRevision, ...command },
      );
      const parsed = readPlaybackResponse(result, roomId);
      if (!parsed) throw new RoomRequestError('The playback service returned an unexpected response.', 502);
      acceptPlayback(parsed);
      return true;
    } catch (error) {
      if (error instanceof RoomRequestError && error.status === 409) {
        await Promise.allSettled([loadPlayback(), loadQueue()]);
        setMessage('Playback changed in the room. The latest state is shown; try your action again.');
      } else {
        setMessage(messageFor(error, 'Playback command could not be sent.'));
      }
      setRateInput(String(playbackRef.current?.playbackRate ?? 1));
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function addQueueItem(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner || busy) return;
    const sourceUrl = mediaUrl(sourceUrlInput.trim());
    if (!sourceUrl) {
      setMessage('Use a direct HTTPS media URL. HTTP is allowed only for localhost during development.');
      return;
    }
    const title = titleInput.trim() || inferTitle(sourceUrl);
    setBusy(true);
    setMessage('');
    try {
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue`, 'POST', { sourceUrl, title });
      const created = readQueueItemResponse(result, roomId);
      if (!created) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
      setSourceUrlInput('');
      setTitleInput('');
      selectedItemRef.current = created.item.id;
      setSelectedItemId(created.item.id);
      await loadQueue();
    } catch (error) {
      setMessage(messageFor(error, 'Could not add this URL to the queue.'));
    } finally {
      setBusy(false);
    }
  }

  async function loadSelected() {
    const selected = queueRef.current?.items.find((item) => item.id === selectedItemId);
    if (!selected) {
      setMessage('Choose a queue item to load.');
      return;
    }
    localMediaPermissionRef.current = selected.sourceUrl;
    const loaded = await runCommand({ command: 'load', sourceUrl: selected.sourceUrl, title: selected.title });
    if (loaded) {
      setLocalSourceLoaded(true);
      setLocalMessage('');
    } else {
      localMediaPermissionRef.current = null;
    }
  }

  function loadOnThisDevice() {
    const source = playback?.sourceUrl;
    if (!source) return;
    localMediaPermissionRef.current = source;
    setLocalSourceLoaded(true);
    setLocalMessage('');
  }

  function unloadOnThisDevice() {
    localMediaPermissionRef.current = null;
    setLocalSourceLoaded(false);
    setLocalMessage('Media was unloaded on this device.');
  }

  async function nextItem() {
    if (!isOwner || busy) return;
    setBusy(true);
    setMessage('');
    try {
      const result = await roomRequest(`/api/rooms/${encodeURIComponent(roomId)}/queue/next`, 'POST', {
        expectedRevision: playbackRef.current?.revision ?? 0,
      });
      const parsed = readPlaybackResponse(result, roomId);
      if (!parsed) throw new RoomRequestError('The playback service returned an unexpected response.', 502);
      acceptPlayback(parsed);
      await loadQueue();
    } catch (error) {
      if (error instanceof RoomRequestError && error.status === 409) {
        await Promise.allSettled([loadPlayback(), loadQueue()]);
        setMessage('Playback changed in the room. The latest state is shown; try Next again.');
      } else {
        setMessage(messageFor(error, 'Could not advance the queue.'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function changeQueueItem(itemId: string, action: 'remove' | 'move', direction?: 'up' | 'down') {
    if (!isOwner || busy || !UUID_PATTERN.test(itemId)) return;
    setBusy(true);
    setMessage('');
    try {
      const expectedRevision = queueRef.current?.revision ?? 0;
      const body: Record<string, string | number | boolean> = action === 'move' && direction
        ? { expectedRevision, direction }
        : { expectedRevision };
      const result = await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/queue/${encodeURIComponent(itemId)}/${action}`,
        'POST',
        body,
      );
      const parsed = readRoomQueue(result, roomId);
      if (!parsed) throw new RoomRequestError('The queue service returned an unexpected response.', 502);
      acceptQueue(parsed);
      if (selectedItemId === itemId && !parsed.items.some((item) => item.id === itemId)) {
        selectedItemRef.current = '';
        setSelectedItemId('');
      }
    } catch (error) {
      if (error instanceof RoomRequestError && error.status === 409) {
        await loadQueue();
        setMessage('The queue changed in the room. The latest order is shown; try again.');
      } else {
        setMessage(messageFor(error, 'Could not update the queue.'));
      }
    } finally {
      setBusy(false);
    }
  }

  async function seekTo(value: number) {
    setCurrentTime(value);
    if (videoRef.current) videoRef.current.currentTime = value;
    await runCommand({ command: 'seek', positionMs: Math.round(value * 1_000) });
  }

  function onVideoTimeUpdate() {
    const video = videoRef.current;
    if (!video) return;
    const now = Date.now();
    if (now - lastTimeDisplayRef.current >= 500) {
      lastTimeDisplayRef.current = now;
      setCurrentTime(video.currentTime);
    }
  }

  function onLoadedMetadata() {
    const video = videoRef.current;
    if (!video) return;
    setDuration(Number.isFinite(video.duration) ? video.duration : 0);
    synchronizeLocalPlayer();
  }

  async function startLocalPlayback() {
    try {
      await videoRef.current?.play();
      setLocalMessage('');
    } catch {
      setLocalMessage('This browser could not start the media. Check the URL and format.');
    }
  }

  const connectionLabel = connection === 'connected'
    ? 'Live sync connected'
    : connection === 'reconnecting'
      ? 'Reconnecting sync'
      : connection === 'paused'
        ? 'Sync paused while hidden'
        : connection === 'fallback'
          ? 'Periodic sync only'
        : 'Connecting sync';

  if (loadState === 'loading') {
    return <section className="playback-panel"><p className="auth-status" role="status" aria-live="polite">Connecting to room playback…</p></section>;
  }
  if (loadState === 'signed-out') {
    return (
      <section className="playback-panel" aria-labelledby="playback-title">
        <div className="playback-section-heading"><h3 id="playback-title">Synchronized playback</h3></div>
        <p className="form-message" role="alert">Sign in to view room playback.</p>
        <Link className="button-primary auth-action-link" href={`/login?next=${encodeURIComponent(`/rooms/${roomId}`)}`}>Sign in</Link>
      </section>
    );
  }
  if (loadState === 'no-access') {
    return (
      <section className="playback-panel" aria-labelledby="playback-title">
        <div className="playback-section-heading"><h3 id="playback-title">Synchronized playback</h3></div>
        <p className="form-message" role="status">Your access to this room has ended.</p>
        <Link className="button-secondary auth-action-link" href="/rooms">Back to rooms</Link>
      </section>
    );
  }
  if (loadState === 'unavailable' || !queue) {
    return (
      <section className="playback-panel" aria-labelledby="playback-title">
        <div className="playback-section-heading"><h3 id="playback-title">Synchronized playback</h3><span className="sync-state">Unavailable</span></div>
        <p className="form-message" role="status">{message || 'Playback service is unavailable.'}</p>
        <button className="button-secondary" type="button" onClick={() => {
          streamDisabledRef.current = false;
          void refresh();
        }}>Try again</button>
      </section>
    );
  }

  return (
    <section className="playback-panel" aria-labelledby="playback-title">
      <div className="playback-section-heading">
        <div>
          <p className="status-kicker">Direct browser media · no server relay</p>
          <h3 id="playback-title">Synchronized playback</h3>
        </div>
        <span className={`sync-state sync-${connection}`} role="status" aria-live="polite">
          <span className="badge-dot" aria-hidden="true" />{connectionLabel}
        </span>
      </div>

      <PlaybackPlayerView
        roomId={roomId}
        playback={playback}
        isOwner={isOwner}
        busy={busy}
        localSourceLoaded={localSourceLoaded}
        localMessage={localMessage}
        videoRef={videoRef}
        currentTime={currentTime}
        duration={duration}
        rateInput={rateInput}
        onLoadedMetadata={onLoadedMetadata}
        onTimeUpdate={onVideoTimeUpdate}
        onVideoError={() => setLocalMessage('This browser could not play the media URL or format.')}
        onLoadOnThisDevice={loadOnThisDevice}
        onPlayOnThisDevice={() => void startLocalPlayback()}
        onUnloadOnThisDevice={unloadOnThisDevice}
        onTogglePlayback={() => void runCommand({ command: playback?.isPlaying ? 'pause' : 'play' })}
        onSeekChange={(time) => {
          setCurrentTime(time);
          if (videoRef.current) videoRef.current.currentTime = time;
        }}
        onSeekCommit={(time) => void seekTo(time)}
        onSeekKeyUp={(time, key) => {
          if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) void seekTo(time);
        }}
        onRateChange={(value) => {
          const playbackRate = Number(value);
          setRateInput(value);
          void runCommand({ command: 'rate', playbackRate });
        }}
        onLoopChange={(loop) => void runCommand({ command: 'loop', loop })}
      />

      <PlaybackQueuePanel
        roomId={roomId}
        isOwner={isOwner}
        busy={busy}
        queue={queue}
        currentQueueItemId={playback?.currentQueueItemId ?? null}
        selectedItemId={selectedItemId}
        sourceUrlInput={sourceUrlInput}
        titleInput={titleInput}
        onSourceUrlChange={setSourceUrlInput}
        onTitleChange={setTitleInput}
        onAddQueueItem={addQueueItem}
        onLoadSelected={() => void loadSelected()}
        onNextItem={() => void nextItem()}
        onSelectItem={setSelectedItemId}
        onChangeQueueItem={(itemId, action, direction) => void changeQueueItem(itemId, action, direction)}
      />

      {message ? <p className="form-message" role="status" aria-live="polite">{message}</p> : null}
    </section>
  );
}
