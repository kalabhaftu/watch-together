import { useState } from 'react';
import { useDesktopRoomMessageOutbox } from './useDesktopRoomMessageOutbox';
import { useDesktopRoomChatHistory } from './useDesktopRoomChatHistory';
import { useDesktopRoomChatSend } from './useDesktopRoomChatSend';
import { useDesktopMessageAttachments } from './useDesktopMessageAttachments';

export type { RoomMessage, SyncState } from './useDesktopRoomChatHistory';

/** Composes the independent room-history and message-send workflows for the chat screen. */
export function useDesktopRoomChat(roomId: string, accountId: string, canSend: boolean) {
  const [chatError, setChatError] = useState('');
  const { recordSentMessage, ...history } = useDesktopRoomChatHistory({ roomId, setError: setChatError });
  const disabled = history.syncState === 'unavailable' || !canSend;
  const outbox = useDesktopRoomMessageOutbox({
    accountId,
    roomId,
    disabled,
    onMessageCreated: recordSentMessage,
  });
  const attachments = useDesktopMessageAttachments({
    scope: { kind: 'room', id: roomId },
    accountId,
  });
  const send = useDesktopRoomChatSend({
    accountId,
    roomId,
    disabled,
    setError: setChatError,
    onQueueMessage: outbox.enqueue,
    hasAttachments: attachments.items.length > 0,
    uploadAttachments: attachments.uploadSelected,
    clearAttachments: attachments.clear,
  });

  return { ...history, ...send, ...outbox, attachments, chatError };
}
