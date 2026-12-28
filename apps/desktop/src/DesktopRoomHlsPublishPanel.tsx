import { useRef, useState, type RefObject } from 'react';
import type { PlaybackSource } from './desktop-playback-contracts';
import type { useDesktopPlaybackController } from './useDesktopPlaybackController';
import { DesktopRoomHlsPublishControl } from './DesktopRoomHlsPublishControl';
import { useDesktopRoomHlsPublisher } from './useDesktopRoomHlsPublisher';

export function DesktopRoomHlsPublishPanel({ roomId, accountId, room, file, videoRef }: {
  roomId: string; accountId: string; room: ReturnType<typeof useDesktopPlaybackController>;
  file: File | null; videoRef: RefObject<HTMLVideoElement | null>;
}) {
  const sourceUrl = room.playback?.source.kind === 'url' ? room.playback.source.url : null;
  const publisher = useDesktopRoomHlsPublisher(roomId, accountId, sourceUrl);
  const previous = useRef<{ source: PlaybackSource; title: string } | null>(null);
  const [master, setMaster] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = Boolean(master && sourceUrl === master);

  async function publish() {
    const video = videoRef.current;
    const playback = room.playback;
    if (busy || !file || !video || video.paused || playback?.source.kind !== 'local-file') return;
    setBusy(true); setError('');
    try {
      const url = await publisher.startFile(video, file);
      if (!url) return;
      if (await room.loadSource(url, playback.title) !== 'success') { publisher.stop(); return; }
      previous.current = { source: playback.source, title: playback.title };
      setMaster(url);
      await room.sendCommand('play');
    } catch { publisher.stop(); setError('Could not publish this file.'); }
    finally { setBusy(false); }
  }

  async function stop() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      if (active && previous.current && await room.sendCommand('load', previous.current) !== 'success') {
        setError('Could not restore the local source. Try again.'); return;
      }
      publisher.stop(); previous.current = null; setMaster(null);
    } finally { setBusy(false); }
  }

  if (!room.isOwner || (!active && !(file && room.playback?.source.kind === 'local-file'))) return null;
  return <>
    <DesktopRoomHlsPublishControl publisher={publisher} canStart={Boolean(file && room.playback?.isPlaying && !busy && !room.busy)}
      active={active} busy={busy || room.busy} onStart={() => void publish()} onStop={() => void stop()} />
    {error && <p role="alert">{error}</p>}
  </>;
}
