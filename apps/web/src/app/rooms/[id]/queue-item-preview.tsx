'use client';

import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Film01Icon } from '@hugeicons/core-free-icons';
import { youtubeVideoIdFromUrl } from '../../../../../../packages/contracts/youtube-playback';
import { readLocalFileQueueReference } from '../../../../../../packages/contracts/room-playback';
import { readTmdbCatalogLink } from '../../../../../../packages/contracts/discovery';
import { roomMediaAssetIdFromPlaybackUrl } from '../../../../../../packages/contracts/room-media';
import type { QueueItem } from '../../playback-contracts';
import { youtubeThumbnailUrl } from '../youtube-thumbnail';

function sourceLabel(item: QueueItem, roomId: string, youtubeId: string | null): string {
  if (youtubeId) return 'YouTube';
  if (readLocalFileQueueReference(item.sourceUrl)) return 'Local video · matching file required';
  if (readTmdbCatalogLink(item.sourceUrl)) return 'Catalog details';
  if (roomMediaAssetIdFromPlaybackUrl(item.sourceUrl, roomId)) return 'Shared upload';
  try {
    return new URL(item.sourceUrl).hostname;
  } catch {
    return 'Video link';
  }
}

export function QueueItemPreview({ item, roomId, current }: { item: QueueItem; roomId: string; current: boolean }) {
  const videoId = youtubeVideoIdFromUrl(item.sourceUrl);
  const [failedId, setFailedId] = useState<string | null>(null);
  return <div className="queue-select">
    <span className="queue-index">{item.position + 1}</span>
    <span className="queue-preview-art" aria-hidden="true">
      {videoId && failedId !== videoId
        ? <img src={youtubeThumbnailUrl(videoId)} alt="" loading="lazy" onError={() => setFailedId(videoId)} />
        : <HugeiconsIcon icon={Film01Icon} size={20} />}
    </span>
    <span className="queue-item-copy">
      <strong>{item.title}</strong>
      <span>{sourceLabel(item, roomId, videoId)}</span>
    </span>
    {current && <span className="queue-playing">Current</span>}
  </div>;
}
