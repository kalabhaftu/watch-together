'use client';
import { confirmAction } from '../../ui/confirm-action';
import { ThemeSelect } from '../../ui/theme-select';


import { useState, type FormEvent } from 'react';
import { clearRoomChat } from './room-chat-clear-client';

export function RoomChatClearControls({ roomId }: { roomId: string }) {
  const [scope, setScope] = useState<'author' | 'all'>('author');
  const [username, setUsername] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const author = scope === 'author' ? username.trim().toLowerCase() : null;
    if (author !== null && !/^[a-z0-9_]{3,24}$/.test(author)) {
      setFailed(true); setMessage('Enter a valid username.'); return;
    }
    if (!await confirmAction(`Delete up to 500 messages ${author ? `from @${author}` : 'from the entire room'}? This cannot be undone.`, 'Delete messages')) return;
    setBusy(true); setMessage(''); setFailed(false);
    try {
      const result = await clearRoomChat(roomId, author);
      setMessage(`Deleted ${result.deletedCount} messages.${result.hasMore ? ' More remain. Confirm again to clear the next batch.' : ''}`);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'The outcome is uncertain. Review chat before retrying.');
    } finally { setBusy(false); }
  }

  return <form className="room-access" onSubmit={(event) => void submit(event)}>
    <h4>Clear chat history</h4>
    <p>Delete messages in batches of up to 500. Deleted messages cannot be restored.</p>
    <label>Messages to clear
      <ThemeSelect value={scope} disabled={busy} onChange={(event) => setScope(event.currentTarget.value as 'author' | 'all')}>
        <option value="author">One author</option><option value="all">Entire room</option>
      </ThemeSelect>
    </label>
    {scope === 'author' ? <label>Username
      <input value={username} required minLength={3} maxLength={24} disabled={busy}
        onChange={(event) => setUsername(event.currentTarget.value)} />
    </label> : null}
    <button type="submit" className="button-secondary" disabled={busy}>{busy ? 'Clearing…' : 'Clear messages'}</button>
    {message ? <p role={failed ? 'alert' : 'status'}>{message}</p> : null}
  </form>;
}
