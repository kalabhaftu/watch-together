import type { DirectMessage } from '../../../packages/contracts/direct-messages';

export function mergeDirectMessages(current: DirectMessage[], incoming: DirectMessage[]): DirectMessage[] {
  const bySequence = new Map(current.map((message) => [message.sequence, message]));
  let changed = false;
  for (const message of incoming) {
    const existing = bySequence.get(message.sequence);
    if (!existing || existing.id !== message.id || existing.conversationId !== message.conversationId ||
      existing.content !== message.content || existing.createdAt !== message.createdAt ||
      existing.editedAt !== message.editedAt || existing.deletedAt !== message.deletedAt ||
      existing.sender.userId !== message.sender.userId || existing.sender.username !== message.sender.username ||
      existing.sender.displayName !== message.sender.displayName ||
      existing.replyTo?.id !== message.replyTo?.id ||
      existing.replyTo?.sequence !== message.replyTo?.sequence ||
      existing.replyTo?.senderDisplayName !== message.replyTo?.senderDisplayName ||
      existing.replyTo?.excerpt !== message.replyTo?.excerpt) changed = true;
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

export function readableDirectMessageError(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') return error.message;
  return 'The messages service could not complete the request.';
}
