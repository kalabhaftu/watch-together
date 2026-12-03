'use client';

import { useCallback, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  readCreatedMessage,
  readDirectMessageChangesResponse,
  readDirectMessageEditRequest,
  type DirectMessage,
} from '../../../../../packages/contracts/direct-messages';
import { DirectMessagesError, directMessagesRequest } from './messages-client';
import type { ConversationListState } from './use-conversation-list';

type MutationCallbacks = {
  replaceMessage(message: DirectMessage): void;
  refreshSearch(): void | Promise<void>;
  setState: Dispatch<SetStateAction<ConversationListState>>;
  setSelectedId: Dispatch<SetStateAction<string | null>>;
};

function messagePath(conversationId: string, messageId: string): string {
  return `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`;
}

export function useDirectMessageMutations({
  conversationId,
  disabled,
  replaceMessage,
  refreshSearch,
  setState,
  setSelectedId,
}: {
  conversationId: string | null;
  disabled: boolean;
} & MutationCallbacks) {
  const [mutatingMessageIds, setMutatingMessageIds] = useState<ReadonlySet<string>>(() => new Set());
  const [error, setError] = useState('');
  const conversationIdRef = useRef(conversationId);
  const disabledRef = useRef(disabled);
  const callbacksRef = useRef<MutationCallbacks>({ replaceMessage, refreshSearch, setState, setSelectedId });
  const versions = useRef(new Map<string, number>());

  conversationIdRef.current = conversationId;
  disabledRef.current = disabled;
  callbacksRef.current = { replaceMessage, refreshSearch, setState, setSelectedId };

  useEffect(() => {
    versions.current.clear();
    setMutatingMessageIds(new Set());
    setError('');
  }, [conversationId, disabled]);

  const nextVersion = useCallback((messageId: string) => {
    const version = (versions.current.get(messageId) ?? 0) + 1;
    versions.current.set(messageId, version);
    return version;
  }, []);

  const isCurrent = useCallback((conversation: string, messageId: string, version: number) =>
    conversationIdRef.current === conversation && !disabledRef.current && versions.current.get(messageId) === version,
  []);

  const finishMutation = useCallback((messageId: string) => {
    setMutatingMessageIds((current) => {
      if (!current.has(messageId)) return current;
      const next = new Set(current);
      next.delete(messageId);
      return next;
    });
  }, []);

  const reportFailure = useCallback((cause: unknown, action: 'update' | 'delete' | 'refresh') => {
    if (cause instanceof DirectMessagesError && cause.status === 401) {
      callbacksRef.current.setState('signed-out');
      setError('Your sign-in expired. Sign in again to continue this conversation.');
      return;
    }
    if (cause instanceof DirectMessagesError && cause.status === 404 && action === 'refresh') {
      callbacksRef.current.setSelectedId(null);
      setError('This conversation is no longer available.');
      return;
    }
    if (cause instanceof DirectMessagesError && cause.status === 409) {
      callbacksRef.current.setState('signed-out');
      setError('Your signed-in account changed. Sign in again before editing messages.');
      return;
    }
    setError(cause instanceof DirectMessagesError
      ? cause.message
      : action === 'refresh'
        ? 'The changed message could not be refreshed. Try again.'
        : `The message could not be ${action === 'update' ? 'updated' : 'deleted'}. Try again.`);
  }, []);

  const refreshChangedMessage = useCallback(async (messageId: string): Promise<boolean> => {
    const selectedConversationId = conversationIdRef.current;
    if (!selectedConversationId || disabledRef.current) return false;
    const version = nextVersion(messageId);
    setError('');
    const params = new URLSearchParams({ ids: messageId });
    try {
      const payload = await directMessagesRequest(
        `/api/direct-messages/conversations/${encodeURIComponent(selectedConversationId)}/messages/changes?${params.toString()}`,
        'GET',
      );
      const result = readDirectMessageChangesResponse(payload, selectedConversationId);
      if (!result) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
      if (!isCurrent(selectedConversationId, messageId, version)) return false;
      const changedMessage = result.messages.find((message) => message.id === messageId);
      if (changedMessage) callbacksRef.current.replaceMessage(changedMessage);
      void callbacksRef.current.refreshSearch();
      return true;
    } catch (cause) {
      if (isCurrent(selectedConversationId, messageId, version)) reportFailure(cause, 'refresh');
      return false;
    }
  }, [isCurrent, nextVersion, reportFailure]);

  const refreshChangedMessages = useCallback(async (messageIds: readonly string[]): Promise<boolean> => {
    const selectedConversationId = conversationIdRef.current;
    if (!selectedConversationId || disabledRef.current || messageIds.length === 0) return false;
    const uniqueIds = [...new Set(messageIds)];
    const requestVersions = new Map(uniqueIds.map((messageId) => [messageId, nextVersion(messageId)]));
    setError('');
    try {
      for (let start = 0; start < uniqueIds.length; start += 50) {
        if (conversationIdRef.current !== selectedConversationId || disabledRef.current) return false;
        const batch = uniqueIds.slice(start, start + 50);
        const params = new URLSearchParams({ ids: batch.join(',') });
        const payload = await directMessagesRequest(
          `/api/direct-messages/conversations/${encodeURIComponent(selectedConversationId)}/messages/changes?${params.toString()}`,
          'GET',
        );
        const result = readDirectMessageChangesResponse(payload, selectedConversationId);
        if (!result) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
        if (conversationIdRef.current !== selectedConversationId || disabledRef.current) return false;
        const requestedIds = new Set(batch);
        for (const message of result.messages) {
          if (requestedIds.has(message.id) && versions.current.get(message.id) === requestVersions.get(message.id)) {
            callbacksRef.current.replaceMessage(message);
          }
        }
      }
      void callbacksRef.current.refreshSearch();
      return true;
    } catch (cause) {
      const messageId = uniqueIds[0]!;
      const version = requestVersions.get(messageId)!;
      if (isCurrent(selectedConversationId, messageId, version)) reportFailure(cause, 'refresh');
      return false;
    }
  }, [isCurrent, nextVersion, reportFailure]);

  const editMessage = useCallback(async (message: DirectMessage, content: string): Promise<boolean> => {
    const selectedConversationId = conversationIdRef.current;
    if (
      !selectedConversationId || disabledRef.current || message.conversationId !== selectedConversationId ||
      message.deletedAt !== null
    ) return false;
    const request = readDirectMessageEditRequest({ content, expectedAccountId: message.sender.userId });
    if (!request) {
      setError('Message text must contain 1–2,000 characters.');
      return false;
    }

    const version = nextVersion(message.id);
    setMutatingMessageIds((current) => new Set(current).add(message.id));
    setError('');
    try {
      const payload = await directMessagesRequest(messagePath(selectedConversationId, message.id), 'PATCH', request);
      const updated = readCreatedMessage(payload, selectedConversationId);
      if (!updated || updated.id !== message.id || updated.sender.userId !== message.sender.userId) {
        throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
      }
      if (conversationIdRef.current !== selectedConversationId || disabledRef.current) return false;
      if (versions.current.get(message.id) === version) {
        callbacksRef.current.replaceMessage(updated);
        void callbacksRef.current.refreshSearch();
      }
      return true;
    } catch (cause) {
      if (isCurrent(selectedConversationId, message.id, version)) reportFailure(cause, 'update');
      return false;
    } finally {
      finishMutation(message.id);
    }
  }, [finishMutation, isCurrent, nextVersion, reportFailure]);

  const deleteMessage = useCallback(async (message: DirectMessage): Promise<boolean> => {
    const selectedConversationId = conversationIdRef.current;
    if (
      !selectedConversationId || disabledRef.current || message.conversationId !== selectedConversationId ||
      message.deletedAt !== null
    ) return false;

    const version = nextVersion(message.id);
    setMutatingMessageIds((current) => new Set(current).add(message.id));
    setError('');
    try {
      await directMessagesRequest(messagePath(selectedConversationId, message.id), 'DELETE');
      if (!isCurrent(selectedConversationId, message.id, version)) return false;
      callbacksRef.current.replaceMessage({
        ...message,
        content: '',
        deletedAt: new Date().toISOString(),
      });
      void callbacksRef.current.refreshSearch();
      void refreshChangedMessage(message.id);
      return true;
    } catch (cause) {
      if (isCurrent(selectedConversationId, message.id, version)) reportFailure(cause, 'delete');
      return false;
    } finally {
      finishMutation(message.id);
    }
  }, [finishMutation, isCurrent, nextVersion, refreshChangedMessage, reportFailure]);

  return {
    mutatingMessageIds,
    error,
    editMessage,
    deleteMessage,
    refreshChangedMessage,
    refreshChangedMessages,
    disabled,
  };
}
