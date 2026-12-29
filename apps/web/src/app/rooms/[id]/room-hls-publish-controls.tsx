'use client';

import { useRef, useState, type RefObject } from 'react';
import type { PlaybackSnapshot, PlaybackSource } from '../../playback-contracts';
import { useRoomHlsRelayPublisher } from './use-room-hls-relay-publisher';

type RelayCommand = { command: 'load'; source: PlaybackSource; title: string } | { command: 'play' };

export function RoomHlsPublishControls({ roomId, owner, playback, file, videoRef, runCommand, onLoadRelay, getPlaybackSnapshot, audioTrackId, audioSelectionBusy }: {
  roomId: string; owner: boolean; playback: PlaybackSnapshot | null; file: File | null;
  videoRef: RefObject<HTMLVideoElement | null>; runCommand(command: RelayCommand): Promise<boolean>;
  onLoadRelay(url: string): void;
  getPlaybackSnapshot(): PlaybackSnapshot | null;
  audioTrackId?: number;
  audioSelectionBusy: boolean;
}) {
  const sourceUrl = playback?.source.kind === 'url' ? playback.source.url : null;
  const publisher = useRoomHlsRelayPublisher(roomId, sourceUrl);
  const previous = useRef<{ source: PlaybackSource; title: string } | null>(null);
  const [master, setMaster] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const active = Boolean(master && sourceUrl === master);
  const publishing = active && publisher.phase === 'publishing';
  const preparing = busy && publisher.phase === 'starting';
  async function publish() {
    const video = videoRef.current;
    if (busy || audioSelectionBusy || !file || !video || video.paused || playback?.source.kind !== 'local-file') return;
    setBusy(true); setError('');
    try {
      const url = await publisher.start(file, video, audioTrackId);
      if (!url) return;
      const current = getPlaybackSnapshot();
      if (current?.revision !== playback.revision || current.source.kind !== 'local-file') {
        publisher.stop(); setError('Room playback changed while the stream was preparing. Try again from the current source.'); return;
      }
      if (!await runCommand({ command: 'load', source: { kind: 'url', url }, title: playback.title })) {
        publisher.stop(); return;
      }
      const loaded = getPlaybackSnapshot();
      if (loaded?.source.kind !== 'url' || loaded.source.url !== url) {
        publisher.stop(); setError('Room playback changed before the stream could be opened.'); return;
      }
      previous.current = { source: playback.source, title: playback.title };
      setMaster(url);
      onLoadRelay(url);
      if (!await runCommand({ command: 'play' })) {
        setError('The stream is ready. Start room playback to play it.');
      }
    } catch { publisher.stop(); setError('Could not publish this file.'); }
    finally { setBusy(false); }
  }
  async function stop() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const current = getPlaybackSnapshot();
      const stillPublished = current?.source.kind === 'url' && current.source.url === master;
      if (stillPublished && previous.current && !await runCommand({ command: 'load', ...previous.current })) {
        setError('Could not restore the local source. Try again.'); return;
      }
      publisher.stop(); previous.current = null; setMaster(null);
    } finally { setBusy(false); }
  }
  if (!owner || (!active && !(file && playback?.source.kind === 'local-file'))) return null;
  return <section className="playback-stream-controls" aria-label="Publish local video as HLS">
    <p role="status">{preparing ? 'Preparing the room stream.' : publishing ? 'Publishing a live room stream from your selected file.' : active ? 'Publishing has stopped. Restore the local source to continue.' : 'Play the selected file to publish it as a live room stream.'}</p>
    <button type="button" className="button-secondary" disabled={(busy && !preparing) || (!active && audioSelectionBusy)}
      onClick={() => preparing ? publisher.stop() : void (active ? stop() : publish())}>
      {preparing ? 'Cancel setup' : publishing ? 'Stop publishing' : active ? 'Restore local source' : 'Publish room stream'}
    </button>
    {error || publisher.error ? <p role="alert">{error || publisher.error}</p> : null}
  </section>;
}
