'use client';

import { useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import { Video01Icon } from '@hugeicons/core-free-icons';
import { youtubeThumbnailUrl } from './youtube-thumbnail';

export function YouTubeVideoThumbnail({ videoId, eager = false }: { videoId: string; eager?: boolean }) {
  const [failedId, setFailedId] = useState<string | null>(null);
  return <div className="youtube-video-thumbnail" aria-hidden="true">
    {failedId === videoId
      ? <HugeiconsIcon icon={Video01Icon} size={24} />
      : <img src={youtubeThumbnailUrl(videoId)} alt="" loading={eager ? 'eager' : 'lazy'}
          onError={() => setFailedId(videoId)} />}
  </div>;
}
