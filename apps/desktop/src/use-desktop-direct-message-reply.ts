import { useCallback, useEffect, useMemo, useState } from 'react';
import type { DirectMessage } from '../../../packages/contracts/direct-messages';

export function useDesktopDirectMessageReply({
  accountId,
  conversationId,
  messages,
  disabled,
  loadingMessages,
  historyUnavailable,
  setThreadFeedback,
}: {
  accountId: string;
  conversationId: string | null;
  messages: readonly DirectMessage[];
  disabled: boolean;
  loadingMessages: boolean;
  historyUnavailable: boolean;
  setThreadFeedback(message: string): void;
}) {
  const [selection, setSelection] = useState<{ accountId: string; conversationId: string; messageId: string } | null>(null);
  const activeSelection = selection && selection.accountId.toLowerCase() === accountId.toLowerCase() &&
    selection.conversationId.toLowerCase() === (conversationId ?? '').toLowerCase() ? selection : null;
  const replyMessageId = activeSelection?.messageId ?? null;
  const replyTarget = useMemo(() => {
    if (!replyMessageId) return null;
    return messages.find((message) => message.id.toLowerCase() === replyMessageId.toLowerCase()) ?? null;
  }, [messages, replyMessageId]);
  const replyUnavailableMessage = historyUnavailable
    ? 'Conversation history is unavailable. Reload it or cancel this reply.'
    : replyTarget !== null && replyTarget.deletedAt !== null
      ? 'The original message was deleted. Cancel this reply before sending.'
      : 'The reply target is not in loaded history. Load earlier messages or cancel before sending.';

  useEffect(() => {
    setSelection(null);
  }, [accountId, conversationId]);

  useEffect(() => {
    if (!replyMessageId || loadingMessages) return;
    if (historyUnavailable || !replyTarget || replyTarget.deletedAt !== null) {
      setThreadFeedback(replyUnavailableMessage);
    }
  }, [historyUnavailable, loadingMessages, replyMessageId, replyTarget, replyUnavailableMessage, setThreadFeedback]);

  const chooseReply = useCallback((message: DirectMessage) => {
    if (disabled || !conversationId || message.deletedAt !== null ||
      message.conversationId.toLowerCase() !== conversationId.toLowerCase()) return;
    setSelection({ accountId, conversationId, messageId: message.id });
    setThreadFeedback('');
  }, [accountId, conversationId, disabled, setThreadFeedback]);

  const clearReply = useCallback(() => {
    setSelection(null);
    setThreadFeedback('');
  }, [setThreadFeedback]);
  const replyUnavailable = Boolean(replyMessageId && !loadingMessages &&
    (historyUnavailable || !replyTarget || replyTarget.deletedAt !== null));

  return {
    replyTarget: replyTarget?.deletedAt === null ? replyTarget : null,
    replyToMessageId: replyMessageId,
    replyUnavailable,
    replyUnavailableMessage,
    chooseReply,
    clearReply,
  };
}
