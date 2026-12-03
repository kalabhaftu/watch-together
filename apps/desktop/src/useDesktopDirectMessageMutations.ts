import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  isValidDirectMessageContent,
  type DirectMessage,
} from '../../../packages/contracts/direct-messages';
import {
  deleteDesktopDirectMessage,
  editDesktopDirectMessage,
} from './desktop-direct-messages-client';
import { readableDirectMessageError } from './desktop-direct-message-utils';

type MutationCallbacks = {
  onMessageChanged(message: DirectMessage): void;
  setThreadFeedback: Dispatch<SetStateAction<string>>;
};

export function useDesktopDirectMessageMutations({
  accountId,
  conversationId,
  disabled,
  onMessageChanged,
  setThreadFeedback,
}: {
  accountId: string;
  conversationId: string | null;
  disabled: boolean;
} & MutationCallbacks) {
  const [mutatingMessageIds, setMutatingMessageIds] = useState<ReadonlySet<string>>(() => new Set());
  const conversationIdRef = useRef(conversationId);
  const accountIdRef = useRef(accountId);
  const disabledRef = useRef(disabled);
  const callbacksRef = useRef<MutationCallbacks>({ onMessageChanged, setThreadFeedback });
  const versionsRef = useRef(new Map<string, number>());

  conversationIdRef.current = conversationId;
  accountIdRef.current = accountId;
  disabledRef.current = disabled;
  callbacksRef.current = { onMessageChanged, setThreadFeedback };

  useEffect(() => {
    versionsRef.current.clear();
    setMutatingMessageIds(new Set());
  }, [accountId, conversationId, disabled]);

  const beginMutation = useCallback((messageId: string) => {
    const version = (versionsRef.current.get(messageId) ?? 0) + 1;
    versionsRef.current.set(messageId, version);
    setMutatingMessageIds((current) => new Set(current).add(messageId));
    callbacksRef.current.setThreadFeedback('');
    return version;
  }, []);

  const isCurrent = useCallback((conversation: string, account: string, messageId: string, version: number) =>
    conversationIdRef.current?.toLowerCase() === conversation.toLowerCase() &&
    accountIdRef.current.toLowerCase() === account.toLowerCase() &&
    !disabledRef.current && versionsRef.current.get(messageId) === version,
  []);

  const finishMutation = useCallback((messageId: string) => {
    setMutatingMessageIds((current) => {
      if (!current.has(messageId)) return current;
      const next = new Set(current);
      next.delete(messageId);
      return next;
    });
  }, []);

  const canMutate = useCallback((message: DirectMessage) => {
    const selectedConversation = conversationIdRef.current;
    const currentAccount = accountIdRef.current;
    return !disabledRef.current && selectedConversation !== null &&
      message.conversationId.toLowerCase() === selectedConversation.toLowerCase() &&
      message.sender.userId.toLowerCase() === currentAccount.toLowerCase() &&
      message.deletedAt === null;
  }, []);

  const editMessage = useCallback(async (message: DirectMessage, content: string): Promise<boolean> => {
    const selectedConversation = conversationIdRef.current;
    const currentAccount = accountIdRef.current;
    if (!selectedConversation || !canMutate(message)) return false;
    if (!isValidDirectMessageContent(content)) {
      callbacksRef.current.setThreadFeedback('Message text must contain 1–2,000 characters.');
      return false;
    }

    const version = beginMutation(message.id);
    try {
      const updated = await editDesktopDirectMessage(selectedConversation, message.id, content, currentAccount);
      if (!isCurrent(selectedConversation, currentAccount, message.id, version)) return false;
      callbacksRef.current.onMessageChanged(updated);
      return true;
    } catch (error) {
      if (isCurrent(selectedConversation, currentAccount, message.id, version)) {
        callbacksRef.current.setThreadFeedback(readableDirectMessageError(error));
      }
      return false;
    } finally {
      finishMutation(message.id);
    }
  }, [beginMutation, canMutate, finishMutation, isCurrent]);

  const deleteMessage = useCallback(async (message: DirectMessage): Promise<boolean> => {
    const selectedConversation = conversationIdRef.current;
    const currentAccount = accountIdRef.current;
    if (!selectedConversation || !canMutate(message)) return false;

    const version = beginMutation(message.id);
    try {
      await deleteDesktopDirectMessage(selectedConversation, message.id);
      if (!isCurrent(selectedConversation, currentAccount, message.id, version)) return false;
      callbacksRef.current.onMessageChanged({
        ...message,
        content: '',
        deletedAt: new Date().toISOString(),
      });
      return true;
    } catch (error) {
      if (isCurrent(selectedConversation, currentAccount, message.id, version)) {
        callbacksRef.current.setThreadFeedback(readableDirectMessageError(error));
      }
      return false;
    } finally {
      finishMutation(message.id);
    }
  }, [beginMutation, canMutate, finishMutation, isCurrent]);

  return { mutatingMessageIds, disabled, editMessage, deleteMessage };
}
