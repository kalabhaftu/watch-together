'use client';

import { useState } from 'react';

export function RoomCoverImage({ roomId, revision, className }: { roomId: string; revision: number; className?: string }) {
  const [failedRevision, setFailedRevision] = useState<number | null>(null);
  if (failedRevision === revision) return <p role="status">The room cover could not be loaded.</p>;
  return <img className={className} src={`/api/rooms/${encodeURIComponent(roomId)}/cover?v=${revision}`}
    alt="Room cover" onError={() => setFailedRevision(revision)} />;
}
