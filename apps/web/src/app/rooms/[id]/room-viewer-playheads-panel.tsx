'use client';

import { useState } from 'react';
import { useRoomViewerPlayheads } from './use-room-viewer-playheads';

function formatPosition(positionMs: number) {
  const seconds = Math.floor(positionMs / 1_000);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor(seconds / 60) % 60;
  const remainder = String(seconds % 60).padStart(2, '0');
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}` : `${minutes}:${remainder}`;
}

export function RoomViewerPlayheadsPanel({ roomId, revision, getPositionMs }: {
  roomId: string;
  revision: number;
  getPositionMs(): number | null;
}) {
  const [enabled, setEnabled] = useState(false);
  const { data, status } = useRoomViewerPlayheads({ roomId, revision, enabled, getPositionMs });

  return (
    <details className="room-access">
      <summary>Viewer playheads</summary>
      <label className="field-label">
        <input type="checkbox" checked={enabled} onChange={(event) => setEnabled(event.currentTarget.checked)} />
        Share my playback position
      </label>
      <p>Other room members can see your position while sharing is enabled. Reports expire after 15 seconds.</p>
      {enabled && status === 'unavailable' && <p role="status">Viewer playheads are temporarily unavailable.</p>}
      {enabled && status === 'loading' && <p role="status">Loading viewer playheads…</p>}
      {enabled && data && (
        <>
          <p>{data.groupPositionMs === null ? 'No positions shared yet.' : `Group position ${formatPosition(data.groupPositionMs)}.`}</p>
          {data.viewers.length > 0 && <ul>{data.viewers.map((viewer) => (
            <li key={viewer.userId} title={viewer.userId}>Member {viewer.userId.slice(0, 8)} · {formatPosition(viewer.positionMs)}</li>
          ))}</ul>}
        </>
      )}
    </details>
  );
}
