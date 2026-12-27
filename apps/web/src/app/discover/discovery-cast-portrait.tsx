'use client';

import { useState } from 'react';

export function DiscoveryCastPortrait({ url, name }: { url: string | null; name: string }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  return url && failedUrl !== url
    ? <img src={url} alt="" loading="lazy" onError={() => setFailedUrl(url)} />
    : <span className="discovery-cast-fallback" aria-hidden="true">{Array.from(name.trim())[0]?.toUpperCase() || '?'}</span>;
}
