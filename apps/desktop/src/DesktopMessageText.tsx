import { useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { splitMessageLinks } from '../../../packages/contracts/message-links';

export function DesktopMessageText({ content }: { content: string }) {
  const [error, setError] = useState('');
  async function open(url: string) {
    setError('');
    try {
      await invoke<void>('desktop_open_message_link', { sourceUrl: url });
    } catch {
      setError('The default browser could not open this link.');
    }
  }
  return <>
    {splitMessageLinks(content).map((part, index) => typeof part === 'string' ? part : (
      <a key={index} href={part.url} onClick={(event) => { event.preventDefault(); void open(part.url); }}
        onAuxClick={(event) => event.preventDefault()}>{part.label}</a>
    ))}
    {error && <span role="status">{error}</span>}
  </>;
}
