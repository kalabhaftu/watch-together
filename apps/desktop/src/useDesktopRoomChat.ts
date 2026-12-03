import { useState } from 'react';
import { useDesktopRoomChatHistory } from './useDesktopRoomChatHistory';
import { useDesktopRoomChatSend } from './useDesktopRoomChatSend';

export type { RoomMessage, SyncState } from './useDesktopRoomChatHistory';

/** Composes the independent room-history and message-send workflows for the chat screen. */
export function useDesktopRoomChat(roomId: string) {
  const [chatError, setChatError] = useState('');
  const { recordSentMessage, ...history } = useDesktopRoomChatHistory({ roomId, setError: setChatError });
  const send = useDesktopRoomChatSend({
    roomId,
    setError: setChatError,
    onMessageCreated: recordSentMessage,
  });

  return { ...history, ...send, chatError };
}
