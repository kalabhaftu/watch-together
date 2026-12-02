import { useState, type FormEventHandler } from 'react';
import type { PlaybackActionResult } from './useDesktopPlaybackController';

function validMediaUrl(value: string): string | null {
  if (value.length > 2_048) return null;
  try {
    const url = new URL(value.trim());
    if (url.username || url.password || !url.hostname) return null;
    if (url.protocol === 'https:') return url.toString();
    if (import.meta.env.DEV && url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
      return url.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function inferTitle(sourceUrl: string): string {
  try {
    const url = new URL(sourceUrl);
    const lastPart = url.pathname.split('/').filter(Boolean).at(-1);
    if (lastPart) {
      const decoded = decodeURIComponent(lastPart).replace(/\.[a-z0-9]{1,8}$/i, '').replace(/[-_]+/g, ' ').replace(/[\u0000-\u001f\u007f]/g, '').trim();
      if (decoded) return Array.from(decoded).slice(0, 120).join('');
    }
    return url.hostname;
  } catch {
    return 'Shared media';
  }
}

export function useDesktopPlaybackSourceForm({
  onLoadSource,
  onAddToQueue,
}: {
  onLoadSource(sourceUrl: string, title: string): Promise<PlaybackActionResult>;
  onAddToQueue(sourceUrl: string, title: string): Promise<boolean>;
}) {
  const [sourceUrlInput, setSourceUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [validationError, setValidationError] = useState('');

  function readInput(): { sourceUrl: string; title: string } | null {
    const sourceUrl = validMediaUrl(sourceUrlInput);
    if (!sourceUrl) {
      setValidationError('Use a valid HTTPS media URL. Local HTTP URLs work only in development.');
      return null;
    }
    setValidationError('');
    return { sourceUrl, title: titleInput.trim() || inferTitle(sourceUrl) };
  }

  const onSubmit: FormEventHandler<HTMLFormElement> = (event) => {
    event.preventDefault();
    const input = readInput();
    if (!input) return;
    void onLoadSource(input.sourceUrl, input.title).then((result) => {
      if (result === 'success') {
        setSourceUrlInput('');
        setTitleInput('');
      }
    });
  };

  function onAddQueueItem() {
    const input = readInput();
    if (!input) return;
    void onAddToQueue(input.sourceUrl, input.title).then((succeeded) => {
      if (succeeded) {
        setSourceUrlInput('');
        setTitleInput('');
      }
    });
  }

  return {
    sourceUrlInput,
    setSourceUrlInput,
    titleInput,
    setTitleInput,
    validationError,
    clearValidationError: () => setValidationError(''),
    onSubmit,
    onAddQueueItem,
  };
}
