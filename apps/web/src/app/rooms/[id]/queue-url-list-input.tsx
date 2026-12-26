'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { fetchQueueUrlList } from '../../../../../../packages/browser-queue/fetch-queue-url-list';

export function QueueUrlListInput({ disabled, onLoaded }: {
  disabled: boolean;
  onLoaded(text: string): void;
}) {
  const id = useId();
  const request = useRef<AbortController | null>(null);
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => () => { request.current?.abort(); request.current = null; }, []);
  useEffect(() => {
    if (disabled && request.current) {
      request.current.abort();
      request.current = null;
      setLoading(false);
    }
  }, [disabled]);

  async function load() {
    if (disabled || request.current || !url.trim()) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true); setMessage(''); setFailed(false);
    try {
      const text = await fetchQueueUrlList(url, controller.signal);
      if (request.current !== controller) return;
      onLoaded(text);
      setUrl('');
      setMessage('List loaded. Review the preview before importing.');
    } catch (error) {
      if (request.current !== controller) return;
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'The text list could not be loaded.');
    } finally {
      if (request.current === controller) { request.current = null; setLoading(false); }
    }
  }

  return (
    <details className="media-queue-add">
      <summary>Load video links from a URL</summary>
      <p>The text server receives a request from this device and must allow cross-origin access. Loading replaces the current preview.</p>
      <label htmlFor={id}>Public HTTPS text-list URL</label>
      <input id={id} type="url" value={url} maxLength={2048} autoComplete="off" spellCheck={false}
        disabled={disabled || loading} onChange={(event) => { setUrl(event.currentTarget.value); setMessage(''); }} />
      <button className="button-secondary" type="button" disabled={disabled || loading || !url.trim()}
        onClick={() => void load()}>{loading ? 'Loading…' : 'Load list'}</button>
      {message && <p className="form-message" role={failed ? 'alert' : 'status'}>{message}</p>}
    </details>
  );
}
