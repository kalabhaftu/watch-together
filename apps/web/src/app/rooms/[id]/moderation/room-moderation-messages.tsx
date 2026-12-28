'use client';

import { useRef, useState } from 'react';
import type { RoomModerators } from '../../../../../../../packages/contracts/room-moderators';
import { roomRequest } from '../../../room-request';
import { readPage, type ChatMessage } from '../room-chat-contracts';
import styles from './room-moderation-settings.module.css';

export function RoomModerationMessages({ roomId, access }: { roomId: string; access: RoomModerators }) {
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const running = useRef(false);
  const base = `/api/rooms/${encodeURIComponent(roomId)}/messages`;

  async function load(older = false) {
    if (running.current || (older && !cursor)) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      const query = older && cursor ? `?limit=30&cursor=${encodeURIComponent(cursor)}` : '?limit=30';
      const page = readPage(await roomRequest(base + query, 'GET'), roomId);
      if (!page) throw new Error('The chat service returned an unexpected response.');
      setMessages((current) => older ? [...(current ?? []), ...page.messages] : page.messages);
      setCursor(page.nextCursor);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load room messages. Try again.'); }
    finally { running.current = false; setBusy(false); }
  }

  async function remove(id: string) {
    if (running.current || confirmId !== id) return;
    running.current = true;
    setBusy(true);
    setError('');
    try {
      await roomRequest(`${base}/${encodeURIComponent(id)}`, 'DELETE');
      setMessages((current) => current?.filter((message) => message.id !== id) ?? null);
      setConfirmId(null);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete the message. Try again.'); }
    finally { running.current = false; setBusy(false); }
  }

  function canDelete(message: ChatMessage): boolean {
    return !message.deletedAt && (access.canManage || access.members.some((member) =>
      member.userId === message.sender.userId && !member.isModerator));
  }

  return (
    <section className={styles.settings} aria-label="Chat moderation">
      <h2>Chat moderation</h2>
      {!messages ? <button className="button-secondary" type="button" disabled={busy} onClick={() => void load()}>Review messages</button> : (
        <>
          <ul className={styles.members}>
            {messages.filter((message) => !message.deletedAt).map((message) => (
              <li key={message.id}>
                <strong>@{message.sender.username}</strong>
                <span>{message.content || 'Attachment'}</span>
                {canDelete(message) ? confirmId === message.id ? (
                  <div className={styles.actions}>
                    <span>Delete this message?</span>
                    <button className="button-primary" type="button" disabled={busy} onClick={() => void remove(message.id)}>Delete message</button>
                    <button className="button-secondary" type="button" disabled={busy} onClick={() => setConfirmId(null)}>Cancel</button>
                  </div>
                ) : <button className="button-secondary" type="button" disabled={busy} onClick={() => setConfirmId(message.id)}>Delete message</button> : null}
              </li>
            ))}
          </ul>
          {cursor ? <button className="button-secondary" type="button" disabled={busy} onClick={() => void load(true)}>Older messages</button> : null}
          <button className="button-secondary" type="button" disabled={busy} onClick={() => void load()}>Refresh messages</button>
        </>
      )}
      {error ? <p role="alert">{error}</p> : null}
    </section>
  );
}
