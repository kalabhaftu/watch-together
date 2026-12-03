import type { DirectMessageSummary } from '../../../../../packages/contracts/direct-messages';

export function formatDirectMessageTime(value: string): string {
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

export function directMessagePreview(conversation: DirectMessageSummary): string {
  if (!conversation.lastMessage) return 'No messages yet';
  return conversation.lastMessage.deletedAt ? 'Message deleted' : conversation.lastMessage.content;
}
