import { useState, type FormEvent } from 'react';
import { clearDesktopRoomChat } from './desktop-room-chat-clear-client';
import { readableDesktopError } from './desktop-error-message';

export function DesktopRoomChatClearControls({ roomId }: { roomId: string }) {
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
    if (!window.confirm(`Delete up to 500 messages ${author ? `from @${author}` : 'from the entire room'}? This cannot be undone.`)) return;
    setBusy(true); setMessage(''); setFailed(false);
    try {
      const result = await clearDesktopRoomChat(roomId, author);
      setMessage(`Deleted ${result.deletedCount} messages.${result.hasMore ? ' More remain. Confirm again to clear the next batch.' : ''}`);
    } catch (error) {
      setFailed(true);
      setMessage(`${readableDesktopError(error)} Review chat before retrying.`);
    } finally { setBusy(false); }
  }

  return <form className="room-settings-form" onSubmit={(event) => void submit(event)}>
    <h3>Clear chat history</h3>
    <p className="field-hint">Delete messages in batches of up to 500. Deleted messages cannot be restored.</p>
    <label className="field-label">Messages to clear
      <select value={scope} disabled={busy} onChange={(event) => setScope(event.currentTarget.value as 'author' | 'all')}>
        <option value="author">One author</option><option value="all">Entire room</option>
      </select>
    </label>
    {scope === 'author' ? <label className="field-label">Username
      <input value={username} required minLength={3} maxLength={24} disabled={busy}
        onChange={(event) => setUsername(event.currentTarget.value)} />
    </label> : null}
    <button type="submit" className="secondary-button" disabled={busy}>{busy ? 'Clearing…' : 'Clear messages'}</button>
    {message ? <p className={`room-settings-feedback${failed ? ' room-settings-feedback-error' : ''}`} role={failed ? 'alert' : 'status'}>{message}</p> : null}
  </form>;
}
