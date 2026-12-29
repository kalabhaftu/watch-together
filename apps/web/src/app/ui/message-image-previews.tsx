'use client';

import { useState } from 'react';
import { splitMessageLinks } from '../../../../../packages/contracts/message-links';
import styles from './message-image-previews.module.css';

function imageLinks(content: string): string[] {
  const urls = new Set<string>();
  for (const part of splitMessageLinks(content)) {
    if (typeof part === 'string') continue;
    const url = new URL(part.url);
    if (/\.(?:png|jpe?g|gif|webp|avif)$/iu.test(url.pathname)) urls.add(part.url);
    if (urls.size === 3) break;
  }
  return [...urls];
}

function MessageImagePreview({ url }: { url: string }) {
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const host = new URL(url).hostname;
  return <div className={styles.preview}>
    {state === 'idle' || state === 'error' ? <>
      <button type="button" onClick={() => setState('loading')}>
        {state === 'error' ? 'Retry image' : 'Load image'} from {host}
      </button>
      {state === 'error' ? <span role="status">Image could not be loaded.</span> : null}
    </> : <>
      {state === 'loading' ? <span role="status">Loading image…</span> : null}
      <a href={url} target="_blank" rel="noopener noreferrer">
        {/* Remote images are requested only after the reader chooses to load them. */}
        <img src={url} alt={`Image linked from ${host}`} referrerPolicy="no-referrer"
          onLoad={() => setState('ready')} onError={() => setState('error')} />
      </a>
    </>}
  </div>;
}

export function MessageImagePreviews({ content }: { content: string }) {
  const urls = imageLinks(content);
  if (!urls.length) return null;
  return <div className={styles.previews} aria-label="Linked images">
    {urls.map((url) => <MessageImagePreview key={url} url={url} />)}
  </div>;
}
