import { useCallback, useEffect, useRef, useState } from 'react';
import {
  isRoomMessageClientId,
  MAX_ROOM_MESSAGE_LENGTH,
  type RoomMessage,
} from '../../../packages/contracts/room-messages';
import { deleteDesktopRoomMessage, editDesktopRoomMessage } from './desktop-room-message-client';
import { readableRoomMessageError } from './desktop-room-message-utils';

export function useDesktopRoomMessageMutations({
  accountId,
  roomId,
  disabled,
  onMessageChanged,
  onMessageDeleted,
}: {
  accountId: string;
  roomId: string;
  disabled: boolean;
  onMessageChanged(message: RoomMessage): void;
  onMessageDeleted(): void;
}) {
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [pendingMessageId, setPendingMessageId] = useState<string | null>(null);
  const [error, setError] = useState<{ messageId: string; message: string } | null>(null);
  const accountIdRef = useRef(accountId);
  const roomIdRef = useRef(roomId);
  const disabledRef = useRef(disabled);
  const revisionRef = useRef(0);
  const callbacksRef = useRef({ onMessageChanged, onMessageDeleted });
  accountIdRef.current = accountId;
  roomIdRef.current = roomId;
  disabledRef.current = disabled;
  callbacksRef.current = { onMessageChanged, onMessageDeleted };

  useEffect(() => {
    revisionRef.current += 1;
    setEditingMessageId(null);
    setEditDraft('');
    setConfirmingDeleteId(null);
    setPendingMessageId(null);
    setError(null);
  }, [accountId, disabled, roomId]);

  const canManage = useCallback((message: RoomMessage) =>
    !disabledRef.current && isRoomMessageClientId(accountIdRef.current) &&
    message.roomId.toLowerCase() === roomIdRef.current.toLowerCase() &&
    message.sender.userId.toLowerCase() === accountIdRef.current.toLowerCase() &&
    message.deletedAt === null,
  []);

  const changeEditDraft = useCallback((value: string) => {
    const characters = Array.from(value);
    setEditDraft(characters.length > MAX_ROOM_MESSAGE_LENGTH
      ? characters.slice(0, MAX_ROOM_MESSAGE_LENGTH).join('')
      : value);
  }, []);

  const startEditing = useCallback((message: RoomMessage) => {
    if (!canManage(message)) return;
    setEditingMessageId(message.id);
    setEditDraft(message.content);
    setConfirmingDeleteId(null);
    setError(null);
  }, [canManage]);

  const cancelEditing = useCallback(() => {
    setEditingMessageId(null);
    setEditDraft('');
    setError(null);
  }, []);

  const requestDelete = useCallback((message: RoomMessage) => {
    if (!canManage(message)) return;
    setEditingMessageId(null);
    setEditDraft('');
    setConfirmingDeleteId(message.id);
    setError(null);
  }, [canManage]);

  const cancelDelete = useCallback(() => {
    setConfirmingDeleteId(null);
    setError(null);
  }, []);

  const saveEdit = useCallback(async (message: RoomMessage) => {
    if (!canManage(message) || editingMessageId !== message.id || pendingMessageId) return;
    const content = editDraft.trim();
    if (!content) {
      setError({ messageId: message.id, message: 'A message cannot be empty.' });
      return;
    }
    const requestRoomId = roomIdRef.current;
    const requestAccountId = accountIdRef.current;
    const revision = ++revisionRef.current;
    setPendingMessageId(message.id);
    setError(null);
    try {
      const updated = await editDesktopRoomMessage(requestRoomId, message.id, content, requestAccountId);
      if (revisionRef.current !== revision || roomIdRef.current.toLowerCase() !== requestRoomId.toLowerCase() ||
        accountIdRef.current.toLowerCase() !== requestAccountId.toLowerCase() || disabledRef.current) return;
      callbacksRef.current.onMessageChanged(updated);
      setEditingMessageId(null);
      setEditDraft('');
    } catch (cause) {
      if (revisionRef.current === revision && roomIdRef.current.toLowerCase() === requestRoomId.toLowerCase()) {
        setError({ messageId: message.id, message: readableRoomMessageError(cause) });
      }
    } finally {
      if (revisionRef.current === revision) setPendingMessageId(null);
    }
  }, [canManage, editDraft, editingMessageId, pendingMessageId]);

  const deleteMessage = useCallback(async (message: RoomMessage) => {
    if (!canManage(message) || confirmingDeleteId !== message.id || pendingMessageId) return;
    const requestRoomId = roomIdRef.current;
    const requestAccountId = accountIdRef.current;
    const revision = ++revisionRef.current;
    setPendingMessageId(message.id);
    setError(null);
    try {
      await deleteDesktopRoomMessage(requestRoomId, message.id);
      if (revisionRef.current !== revision || roomIdRef.current.toLowerCase() !== requestRoomId.toLowerCase() ||
        accountIdRef.current.toLowerCase() !== requestAccountId.toLowerCase() || disabledRef.current) return;
      callbacksRef.current.onMessageChanged({
        ...message,
        content: '',
        deletedAt: new Date().toISOString(),
      });
      callbacksRef.current.onMessageDeleted();
      setConfirmingDeleteId(null);
    } catch (cause) {
      if (revisionRef.current === revision && roomIdRef.current.toLowerCase() === requestRoomId.toLowerCase()) {
        setError({ messageId: message.id, message: readableRoomMessageError(cause) });
      }
    } finally {
      if (revisionRef.current === revision) setPendingMessageId(null);
    }
  }, [canManage, confirmingDeleteId, pendingMessageId]);

  return {
    editingMessageId,
    editDraft,
    confirmingDeleteId,
    pendingMessageId,
    error,
    canManage,
    changeEditDraft,
    startEditing,
    cancelEditing,
    saveEdit,
    requestDelete,
    cancelDelete,
    deleteMessage,
  };
}
