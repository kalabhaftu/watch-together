'use client';

import { useState } from 'react';

export function RoomCoverImage({ roomId, revision, className, audience = 'member' }: {
  roomId: string; revision: number; className?: string; audience?: 'member' | 'guest';
}) {
  const [failedRevision, setFailedRevision] = useState<number | null>(null);
  if (failedRevision === revision) return <p role="status">The room cover could not be loaded.</p>;
  const path = audience === 'guest' ? 'room-guest' : 'rooms';
  return <img className={className} src={`/api/${path}/${encodeURIComponent(roomId)}/cover?v=${revision}`}
    alt="Room cover" onError={() => setFailedRevision(revision)} />;
}
