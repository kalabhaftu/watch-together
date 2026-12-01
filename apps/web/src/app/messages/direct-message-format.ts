import type { DirectMessageSummary } from '../../../../../packages/contracts/direct-messages';

export function formatDirectMessageTime(value: string): string {
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

export function directMessagePreview(conversation: DirectMessageSummary): string {
  return conversation.lastMessage?.content ?? 'No messages yet';
}
