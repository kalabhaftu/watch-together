'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  MAX_ROOM_MESSAGE_LENGTH,
  readRoomMessageResponse,
} from '../../../../../../packages/contracts/room-messages';
import { RoomRequestError, roomRequest } from '../../room-request';
import type { ChatMessage } from './room-chat-contracts';
import { useAutoDismiss } from './use-auto-dismiss';

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function useRoomMessageActions({
  roomId,
  currentAccountId,
  disabled,
  canEditMessages,
  canModerate,
  onPermissionDenied,
  onMessageUpdated,
  onRequestError,
}: {
  roomId: string;
  currentAccountId: string | null;
  disabled: boolean;
  canEditMessages: boolean;
  canModerate: boolean;
  onPermissionDenied(): void;
  onMessageUpdated(message: ChatMessage): void;
  onRequestError(error: unknown, fallback: string): void;
}) {
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [pendingMessageId, setPendingMessageId] = useState<string | null>(null);
  const [error, setError] = useState<{ messageId: string; message: string } | null>(null);
  useAutoDismiss(error, () => setError(null), 8_000);

  useEffect(() => {
    setEditingMessageId(null);
    setEditDraft('');
    setConfirmingDeleteId(null);
    setPendingMessageId(null);
    setError(null);
  }, [currentAccountId, roomId]);

  useEffect(() => {
    if (canEditMessages && !disabled) return;
    setEditingMessageId(null);
    setEditDraft('');
  }, [canEditMessages, disabled]);

  const canManageOwn = useCallback((message: ChatMessage) => (
    !disabled &&
    currentAccountId !== null &&
    UUID_PATTERN.test(currentAccountId) &&
    message.sender.userId.toLowerCase() === currentAccountId.toLowerCase() &&
    message.deletedAt === null
  ), [currentAccountId, disabled]);

  const canEdit = useCallback((message: ChatMessage) => canEditMessages && canManageOwn(message), [canEditMessages, canManageOwn]);
  const canDelete = useCallback((message: ChatMessage) => (
    canManageOwn(message) || (!disabled && canModerate && currentAccountId !== null &&
      UUID_PATTERN.test(currentAccountId) && message.deletedAt === null)
  ), [canManageOwn, canModerate, currentAccountId, disabled]);

  const startEditing = useCallback((message: ChatMessage) => {
    if (!canEdit(message)) return;
    setEditingMessageId(message.id);
    setEditDraft(message.content);
    setConfirmingDeleteId(null);
    setError(null);
  }, [canEdit]);

  const changeEditDraft = useCallback((value: string) => {
    const characters = Array.from(value);
    setEditDraft(characters.length > MAX_ROOM_MESSAGE_LENGTH
      ? characters.slice(0, MAX_ROOM_MESSAGE_LENGTH).join('')
      : value);
  }, []);

  const cancelEditing = useCallback(() => {
    setEditingMessageId(null);
    setEditDraft('');
    setError(null);
  }, []);

  const saveEdit = useCallback(async (message: ChatMessage) => {
    if (!canEdit(message) || editingMessageId !== message.id || pendingMessageId) return;
    const content = editDraft.trim();
    if (!content) {
      setError({ messageId: message.id, message: 'A message cannot be empty.' });
      return;
    }
    if (!currentAccountId) return;

    setPendingMessageId(message.id);
    setError(null);
    try {
      const result = await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(message.id)}`,
        'PATCH',
        { content, expectedAccountId: currentAccountId },
      );
      const response = readRoomMessageResponse(result, roomId);
      if (!response) throw new RoomRequestError('The chat service returned an unexpected response.', 502);
      onMessageUpdated(response.message);
      setEditingMessageId(null);
      setEditDraft('');
    } catch (cause) {
      if (cause instanceof RoomRequestError && cause.status === 403) onPermissionDenied();
      if (cause instanceof RoomRequestError && cause.status === 401) {
        onRequestError(cause, 'Your sign-in expired.');
      } else {
        setError({
          messageId: message.id,
          message: cause instanceof RoomRequestError ? cause.message : 'The message could not be updated. Try again.',
        });
      }
    } finally {
      setPendingMessageId(null);
    }
  }, [canEdit, currentAccountId, editDraft, editingMessageId, onMessageUpdated, onPermissionDenied, onRequestError, pendingMessageId, roomId]);

  const requestDelete = useCallback((message: ChatMessage) => {
    if (!canDelete(message)) return;
    setEditingMessageId(null);
    setEditDraft('');
    setConfirmingDeleteId(message.id);
    setError(null);
  }, [canDelete]);

  const cancelDelete = useCallback(() => {
    setConfirmingDeleteId(null);
    setError(null);
  }, []);

  const deleteMessage = useCallback(async (message: ChatMessage) => {
    if (!canDelete(message) || confirmingDeleteId !== message.id || pendingMessageId) return;
    if (!currentAccountId) return;
    setPendingMessageId(message.id);
    setError(null);
    try {
      await roomRequest(
        `/api/rooms/${encodeURIComponent(roomId)}/messages/${encodeURIComponent(message.id)}`,
        'DELETE',
      );
      onMessageUpdated({ ...message, content: '', attachments: [], deletedAt: new Date().toISOString() });
      setConfirmingDeleteId(null);
    } catch (cause) {
      if (cause instanceof RoomRequestError && cause.status === 403) onPermissionDenied();
      if (cause instanceof RoomRequestError && cause.status === 401) {
        onRequestError(cause, 'Your sign-in expired.');
      } else {
        setError({
          messageId: message.id,
          message: cause instanceof RoomRequestError ? cause.message : 'The message could not be deleted. Try again.',
        });
      }
    } finally {
      setPendingMessageId(null);
    }
  }, [canDelete, confirmingDeleteId, currentAccountId, onMessageUpdated, onPermissionDenied, onRequestError, pendingMessageId, roomId]);

  return {
    editingMessageId,
    editDraft,
    confirmingDeleteId,
    pendingMessageId,
    error,
    canEdit,
    canDelete,
    startEditing,
    changeEditDraft,
    cancelEditing,
    saveEdit,
    requestDelete,
    cancelDelete,
    deleteMessage,
  };
}
