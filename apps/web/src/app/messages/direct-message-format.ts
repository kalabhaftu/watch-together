import type { DirectMessageSummary } from '../../../../../packages/contracts/direct-messages';

const attachmentCountPluralRules = new Intl.PluralRules();

export function formatDirectMessageTime(value: string): string {
  return new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date(value));
}

export function directMessagePreview(conversation: DirectMessageSummary): string {
  if (!conversation.lastMessage) return 'No messages yet';
  if (conversation.lastMessage.deletedAt) return 'Message deleted';
  if (conversation.lastMessage.content) return conversation.lastMessage.content;
  const count = conversation.lastMessage.attachmentCount;
  return attachmentCountPluralRules.select(count) === 'one' ? '1 attachment' : `${count} attachments`;
}
