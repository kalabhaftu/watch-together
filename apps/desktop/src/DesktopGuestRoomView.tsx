import { useCallback, useEffect, useRef, useState } from 'react';
import { createYouTubePlaybackHook } from '../../../packages/youtube-player/use-synchronized-playback';
import type { PlaybackSnapshot } from './desktop-playback-contracts';
import { checkDesktopGuestYouTube, getDesktopGuestRoom } from './desktop-guest-access-client';
import { DesktopYouTubePlaybackSurface } from './DesktopYouTubePlaybackSurface';
import { openDesktopYouTubeExternal } from './desktop-youtube-external-links';
import { useDesktopHlsMediaSource } from './useDesktopHlsMediaSource';

const useGuestYouTubePlayer = createYouTubePlaybackHook({ useCallback, useEffect, useRef, useState });

function expectedPosition(snapshot: PlaybackSnapshot, offset: number): number {
  const elapsed = snapshot.isPlaying ? Math.max(0, Date.now() + offset - Date.parse(snapshot.updatedAt)) / 1000 : 0;
  return snapshot.positionMs / 1000 + elapsed * snapshot.playbackRate;
}

function GuestNativeVideo({ snapshot, url, offset }: { snapshot: PlaybackSnapshot; url: string; offset: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const [blocked, setBlocked] = useState(false);
  const [failed, setFailed] = useState(false);
  const blockedRef = useRef(false);
  const hls = useDesktopHlsMediaSource({ sourceUrl: url, enabled: true, videoRef: video, accountQualityMode: 'auto', onPlaybackError: () => setFailed(true) });

  useEffect(() => {
    const element = video.current;
    if (!element) return;
    let active = true;
    function sync() {
      if (!element || element.readyState < 1) return;
      const target = expectedPosition(snapshot, offset);
      if (Number.isFinite(target) && Math.abs(element.currentTime - target) > 1.25) {
        element.currentTime = Number.isFinite(element.duration) ? Math.min(target, element.duration) : target;
      }
      element.playbackRate = snapshot.playbackRate;
      element.loop = snapshot.loop;
      if (!snapshot.isPlaying) element.pause();
      else if (element.paused && !blockedRef.current) void element.play().catch(() => {
        if (active) { blockedRef.current = true; setBlocked(true); }
      });
    }
    sync();
    const interval = setInterval(sync, 1000);
    element.addEventListener('loadedmetadata', sync);
    return () => { active = false; clearInterval(interval); element.removeEventListener('loadedmetadata', sync); };
  }, [snapshot, offset]);

  return <div>
    <video ref={video} src={!hls.isHlsMediaSource || hls.qualitySupport === 'native' ? url : undefined} playsInline controls
      aria-label={snapshot.title || 'Room video'} onError={() => setFailed(true)} />
    {failed && <p role="alert">This video could not play on your device.</p>}
    {blocked && !failed && <button className="secondary-button" type="button" onClick={() => {
      if (!video.current) return;
      void video.current.play().then(() => { blockedRef.current = false; setBlocked(false); }).catch(() => setBlocked(true));
    }}>Start playback</button>}
  </div>;
}

function GuestYouTubeVideo({ roomId, videoId, snapshot, offset }: { roomId: string; videoId: string; snapshot: PlaybackSnapshot; offset: number }) {
  const player = useGuestYouTubePlayer({
    videoId, playback: snapshot, getPlaybackSnapshot: () => snapshot,
    getExpectedPositionSeconds: () => expectedPosition(snapshot, offset),
    checkEligibility: () => checkDesktopGuestYouTube(roomId, videoId),
    isOwner: false, nativeControls: false, onOwnerCommand: () => {}, onOwnerEnded: () => {},
  });
  return <DesktopYouTubePlaybackSurface phase={player.phase} error={player.error} autoplayBlocked={player.autoplayBlocked}
    hostRef={player.hostRef} onLoad={() => void player.load()} onStartPlayback={player.startPlayback}
    onRetrySynchronization={player.retrySynchronization} onUnload={player.unload}
    onOpenExternal={(destination) => openDesktopYouTubeExternal(destination, videoId)} />;
}

export function DesktopGuestRoomView({ roomId }: { roomId: string }) {
  const [view, setView] = useState<Awaited<ReturnType<typeof getDesktopGuestRoom>> | null>(null);
  const [offset, setOffset] = useState(0);
  const [approvedUrl, setApprovedUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function refresh() {
      const sent = Date.now();
      try {
        const result = await getDesktopGuestRoom(roomId);
        if (!active) return;
        setOffset(Date.parse(result.serverTime) - (sent + Date.now()) / 2);
        setView(result);
        setError('');
        timer = setTimeout(() => void refresh(), 2500);
      } catch (cause) {
        if (!active) return;
        const expired = typeof cause === 'object' && cause !== null && 'status' in cause && cause.status === 401;
        setView(null);
        setApprovedUrl(null);
        setError(expired ? 'Guest access expired or was revoked. Ask the host for a new invite.' : 'Could not connect to the guest room.');
      }
    }
    void refresh();
    return () => { active = false; clearTimeout(timer); };
  }, [roomId, retry]);

  const snapshot = view?.playback;
  const url = snapshot?.source.kind === 'url' ? snapshot.source.url : null;
  return <section aria-label="Guest room playback">
    <h2>{view?.room.name ?? 'Guest room'}</h2>
    {error ? <><p role="alert">{error}</p><button className="secondary-button" type="button" onClick={() => { setError(''); setRetry((value) => value + 1); }}>Try again</button></>
      : !view ? <p role="status">Connecting to room…</p>
      : snapshot && view.youTubeVideoId ? <GuestYouTubeVideo key={view.youTubeVideoId} roomId={roomId} videoId={view.youTubeVideoId} snapshot={snapshot} offset={offset} />
      : snapshot && url && approvedUrl === url ? <GuestNativeVideo key={url} snapshot={snapshot} url={url} offset={offset} />
      : snapshot && url ? <><p>{snapshot.title}</p><button className="primary-button" type="button" onClick={() => setApprovedUrl(url)}>Watch video</button></>
      : <p>{view.sourceUnavailable ? 'This source is available to signed-in room members.' : 'Waiting for the host to choose a video.'}</p>}
  </section>;
}
