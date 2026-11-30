import type { DirectMessageEntry } from './desktop-direct-message-contracts';

export function mergeDirectMessages(current: DirectMessageEntry[], incoming: DirectMessageEntry[]): DirectMessageEntry[] {
  const bySequence = new Map(current.map((message) => [message.sequence, message]));
  let changed = false;
  for (const message of incoming) {
    if (bySequence.get(message.sequence)?.id !== message.id) changed = true;
    bySequence.set(message.sequence, message);
  }
  return changed ? [...bySequence.values()].sort((left, right) => left.sequence - right.sequence) : current;
}

export function formatDirectMessageTime(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? 'Unknown time'
    : new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(date);
}
