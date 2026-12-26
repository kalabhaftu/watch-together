import { useRef, useState } from 'react';
import { MAX_ROOM_QUEUE_IMPORT_ITEMS, type RoomQueueImportRequest } from '../../../packages/contracts/room-queue-import';
import { youtubeWatchUrlFromVideoId } from '../../../packages/contracts/youtube-playback';

type Video = { videoId: string; title: string };

export function DesktopYouTubeQueueSelection({ videos, revision, availableSlots, busy, onImport }: {
  videos: Video[];
  revision: number;
  availableSlots: number;
  busy: boolean;
  onImport(request: RoomQueueImportRequest): Promise<boolean>;
}) {
  const [selected, setSelected] = useState<Video[]>([]);
  const [message, setMessage] = useState('');
  const submitting = useRef(false);
  const limit = Math.min(MAX_ROOM_QUEUE_IMPORT_ITEMS, availableSlots);

  function toggle(video: Video) {
    setMessage('');
    setSelected((previous) => previous.some((item) => item.videoId === video.videoId)
      ? previous.filter((item) => item.videoId !== video.videoId)
      : previous.length < limit ? [...previous, video] : previous);
  }

  async function submit() {
    if (!selected.length || selected.length > limit || busy || submitting.current) return;
    const items = selected.flatMap((video) => {
      const sourceUrl = youtubeWatchUrlFromVideoId(video.videoId);
      return sourceUrl ? [{ sourceUrl, title: video.title }] : [];
    });
    if (items.length !== selected.length) return;
    submitting.current = true;
    setMessage('');
    try {
      const success = await onImport({ expectedRevision: revision, items });
      setMessage(success ? 'Selected videos added to the queue.' : 'Import was not confirmed. Review the queue before selecting videos again.');
    } catch {
      setMessage('Import was not confirmed. Review the queue before selecting videos again.');
    } finally {
      setSelected([]);
      submitting.current = false;
    }
  }

  return <div>
    <p>Select up to {limit} videos to add to the queue. {selected.length} selected.</p>
    {selected.length > limit && <p role="status">The queue has changed. Deselect videos to fit the available space.</p>}
    <ul aria-label="YouTube videos">{videos.map((video) => {
      const checked = selected.some((item) => item.videoId === video.videoId);
      return <li key={video.videoId}><label><input type="checkbox" checked={checked}
        disabled={busy || (!checked && selected.length >= limit)} onChange={() => toggle(video)} /> {video.title}</label></li>;
    })}</ul>
    <button className="secondary-button" type="button" disabled={busy || !selected.length || selected.length > limit}
      onClick={() => void submit()}>Add selected videos</button>
    {message && <p role="status">{message}</p>}
  </div>;
}
