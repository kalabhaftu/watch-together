'use client';

import { useState } from 'react';
import { browserPlaybackMediaType } from '../../../../../../packages/contracts/media-library';
import type { QueueItem } from '../../playback-contracts';
import { MediaLibraryError, loadMediaLibrary } from '../../media-library/media-library-client';
import type { MediaAsset } from '../../media-library/media-library-contract';
import { RoomRequestError } from '../../room-request';
import { queueRoomMediaAsset } from './room-media-client';

type Props = {
  roomId: string;
  isOwner: boolean;
  busy: boolean;
  onAdded(item: QueueItem): void;
};

function errorText(error: unknown): string {
  if (error instanceof RoomRequestError || error instanceof MediaLibraryError) return error.message;
  return 'The media library could not be loaded. Try again shortly.';
}

export function SharedMediaQueuePicker({ roomId, isOwner, busy, onAdded }: Props) {
  const [items, setItems] = useState<MediaAsset[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [adding, setAdding] = useState(false);
  const [message, setMessage] = useState('');

  if (!isOwner) return null;

  async function load() {
    setLoading(true);
    setMessage('');
    try {
      const assets = await loadMediaLibrary();
      const playable = assets.filter((asset) => browserPlaybackMediaType(asset.fileName) !== null);
      setItems(playable);
      setSelectedId((current) => playable.some((asset) => asset.id === current) ? current : playable[0]?.id ?? '');
      setLoaded(true);
      if (playable.length === 0) setMessage('No MP4 or WebM uploads are available to share.');
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setLoading(false);
    }
  }

  async function add() {
    if (!selectedId || busy || adding) return;
    const selected = items.find((item) => item.id === selectedId);
    if (!selected) return;
    setAdding(true);
    setMessage('');
    try {
      const item = await queueRoomMediaAsset(roomId, selected.id);
      onAdded(item);
      setMessage(`Added “${selected.fileName}” to the room queue.`);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setAdding(false);
    }
  }

  return (
    <section className="media-queue-add" aria-labelledby={`shared-media-title-${roomId}`}>
      <div className="room-section-heading">
        <div>
          <h4 id={`shared-media-title-${roomId}`}>Share an upload with this room</h4>
          <p>Choose an MP4 or WebM from your private library. Sharing keeps ownership with you.</p>
        </div>
      </div>
      {!loaded ? (
        <button className="button-secondary" type="button" disabled={loading} onClick={() => void load()}>
          {loading ? 'Loading uploads…' : 'Load my uploads'}
        </button>
      ) : items.length > 0 ? (
        <>
          <label htmlFor={`shared-media-${roomId}`}>Private library upload</label>
          <select id={`shared-media-${roomId}`} value={selectedId} onChange={(event) => setSelectedId(event.currentTarget.value)} disabled={adding || busy}>
            {items.map((item) => (
              <option key={item.id} value={item.id}>
                {item.fileName}
              </option>
            ))}
          </select>
          <div className="media-actions">
            <button className="button-secondary" type="button" disabled={!selectedId || adding || busy} onClick={() => void add()}>
              {adding ? 'Adding…' : 'Add upload to queue'}
            </button>
            <button className="button-secondary" type="button" disabled={loading || adding} onClick={() => void load()}>
              Refresh uploads
            </button>
          </div>
        </>
      ) : (
        <button className="button-secondary" type="button" disabled={loading} onClick={() => void load()}>
          {loading ? 'Loading uploads…' : 'Refresh uploads'}
        </button>
      )}
      {message ? <p className="form-message" role="status" aria-live="polite">{message}</p> : null}
    </section>
  );
}
