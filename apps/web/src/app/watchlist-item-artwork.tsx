'use client';

import { Bookmark01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import { useEffect, useRef, useState } from 'react';
import type { TmdbCatalogLink } from '../../../../packages/contracts/discovery';
import { loadDiscoveryDetails } from './discover/discovery-client';

const posters = new Map<string, Promise<string | null>>();
let pending = Promise.resolve();

function posterFor(link: TmdbCatalogLink): Promise<string | null> {
  const key = link.mediaType + ':' + link.id;
  const existing = posters.get(key);
  if (existing) return existing;
  const result = pending.then(async () => {
    try {
      const detail = await loadDiscoveryDetails(link.mediaType, link.id);
      return detail.available ? detail.media?.posterUrl ?? null : null;
    } catch {
      posters.delete(key);
      return null;
    }
  });
  pending = result.then(() => new Promise<void>(resolve => setTimeout(resolve, 120)));
  posters.set(key, result);
  if (posters.size > 300) posters.delete(posters.keys().next().value!);
  return result;
}

export function WatchlistItemArtwork({ catalog }: { catalog: TmdbCatalogLink | null }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [poster, setPoster] = useState<string | null>(null);
  const [failedPoster, setFailedPoster] = useState<string | null>(null);
  const type = catalog?.mediaType;
  const id = catalog?.id;
  useEffect(() => {
    setPoster(null);
    if (!type || !id) return;
    let active = true;
    const load = () => { void posterFor({ mediaType: type, id }).then(url => { if (active) setPoster(url); }); };
    if (typeof IntersectionObserver === 'undefined') { load(); return () => { active = false; }; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); load(); }
    }, { rootMargin: '150px' });
    if (ref.current) observer.observe(ref.current);
    return () => { active = false; observer.disconnect(); };
  }, [type, id]);
  return <span className="watchlist-artwork" ref={ref} aria-hidden>
    {poster && poster !== failedPoster ? <img src={poster} alt="" loading="lazy" onError={() => setFailedPoster(poster)} />
      : <HugeiconsIcon icon={Bookmark01Icon} size={22} />}
  </span>;
}
