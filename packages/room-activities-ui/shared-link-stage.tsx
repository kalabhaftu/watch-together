/** @jsxRuntime classic */
import * as React from 'react';

export function SharedLinkStage({ url, onOpen }: { url: string | null; onOpen?: (url: string) => void }) {
  let safeUrl: string | null = null;
  try {
    if (url) {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' && !parsed.username && !parsed.password &&
        parsed.hostname.includes('.') && !parsed.port) safeUrl = parsed.href;
    }
  } catch { /* Ignore invalid shared links. */ }
  if (!safeUrl) return <p>Share an HTTPS link to display it here.</p>;
  return <section aria-label="Shared page">
    <iframe key={safeUrl} src={safeUrl} title="Shared page" sandbox="allow-scripts allow-forms"
      referrerPolicy="no-referrer" style={{ display: 'block', width: '100%', height: 'clamp(300px, 55vh, 720px)', border: '1px solid var(--watch-color-border)', borderRadius: 10 }} />
    <p>Some sites do not allow embedding. {onOpen
      ? <button type="button" onClick={() => onOpen(safeUrl!)}>Open shared page</button>
      : <a href={safeUrl} target="_blank" rel="noopener noreferrer">Open shared page</a>}</p>
  </section>;
}
