'use client';

import type { RoomTypingEvent } from '../../../../../../packages/contracts/room-messages';

function typingMessage(users: readonly RoomTypingEvent[]): string {
  const names = users.slice(0, 2).map((user) => user.displayName);
  if (users.length === 1) return `${names[0]} is typing…`;
  if (users.length === 2) return `${names[0]} and ${names[1]} are typing…`;
  return `${names[0]}, ${names[1]} and others are typing…`;
}

export function RoomTypingIndicator({ users }: { users: readonly RoomTypingEvent[] }) {
  if (users.length === 0) return null;
  return <p className="chat-typing-indicator" role="status" aria-live="polite" aria-atomic="true">{typingMessage(users)}</p>;
}
