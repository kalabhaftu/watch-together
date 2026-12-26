import { useState, type RefObject } from 'react';
import type { PlaybackSnapshot } from './desktop-playback-contracts';
import type { DesktopYouTubePlaybackController } from './useDesktopYouTubePlayback';
import { playbackSourceKey } from '../../../packages/contracts/room-playback';

type Props = {
  videoRef: RefObject<HTMLVideoElement | null>;
  localReady: boolean;
  mediaSourceKey: string | null;
  youtubeId: string | null;
  youtube: DesktopYouTubePlaybackController;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  getExpectedPositionSeconds(): number | null;
};

function boundedPosition(target: number, duration: number, loop: boolean): number | null {
  if (!Number.isFinite(target) || !Number.isFinite(duration) || duration <= 0) return null;
  const position = Math.max(0, target);
  return loop ? position % duration : Math.min(position, Math.max(0, duration - 0.05));
}

export function DesktopPlaybackCatchUp({ videoRef, localReady, mediaSourceKey, youtubeId, youtube, getPlaybackSnapshot, getExpectedPositionSeconds }: Props) {
  const [message, setMessage] = useState('');
  const youtubeReady = Boolean(youtubeId && youtube.phase === 'ready' && youtube.loadedVideoId === youtubeId);
  const available = youtubeId ? youtubeReady && youtube.duration > 0 : localReady;

  function catchUp() {
    const snapshot = getPlaybackSnapshot();
    const expected = getExpectedPositionSeconds();
    if (!snapshot || expected === null) { setMessage('Room playback is unavailable.'); return; }

    if (youtubeId) {
      if (!youtubeReady) { setMessage('This player cannot seek yet.'); return; }
      setMessage(youtube.catchUpLocally()
        ? 'Catch-up requested for this player.'
        : 'This player could not catch up to the room.');
      return;
    }

    const video = videoRef.current;
    const snapshotKey = playbackSourceKey(snapshot.source);
    const target = video ? boundedPosition(expected, video.duration, snapshot.loop) : null;
    if (!localReady || mediaSourceKey !== snapshotKey || !video || video.readyState < HTMLMediaElement.HAVE_METADATA || target === null) {
      setMessage('This source cannot seek yet.'); return;
    }
    let seekable = false;
    for (let index = 0; index < video.seekable.length; index += 1) {
      if (target >= video.seekable.start(index) && target <= video.seekable.end(index)) seekable = true;
    }
    if (!seekable) { setMessage('The room position is outside this source’s seekable range.'); return; }
    try {
      video.currentTime = target;
      if (!snapshot.isPlaying) {
        video.pause();
        setMessage('Local player resynchronized to the paused room.');
      } else {
        void video.play().then(() => setMessage('Local player resynchronized to the room.'))
          .catch(() => setMessage('Position updated. Press Play here to start this device.'));
      }
    } catch {
      setMessage('This source could not seek on this device.');
    }
  }

  return <div className="desktop-local-playback-controls">
    <button className="secondary-button" type="button" disabled={!available} onClick={catchUp}>Catch up locally</button>
    {message && <span role="status">{message}</span>}
  </div>;
}
