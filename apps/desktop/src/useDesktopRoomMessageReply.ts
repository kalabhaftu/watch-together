import { useCallback, useEffect, useState } from 'react';
import type { RoomMessage } from '../../../packages/contracts/room-messages';

type ReplySelection = { scope: string; messageId: string };

function messageScope(accountId: string, roomId: string): string {
  return `${accountId.toLowerCase()}:${roomId.toLowerCase()}`;
}

export function useDesktopRoomMessageReply({
  accountId,
  roomId,
  messages,
}: {
  accountId: string;
  roomId: string;
  messages: readonly RoomMessage[];
}) {
  const scope = messageScope(accountId, roomId);
  const [selection, setSelection] = useState<ReplySelection | null>(null);
  const selectedMessageId = selection?.scope === scope ? selection.messageId : null;
  const replyTo = selectedMessageId
    ? messages.find((message) => message.id === selectedMessageId && message.deletedAt === null) ?? null
    : null;

  useEffect(() => {
    setSelection((current) => current?.scope === scope ? current : null);
  }, [scope]);

  useEffect(() => {
    if (!selectedMessageId || replyTo) return;
    setSelection((current) =>
      current?.scope === scope && current.messageId === selectedMessageId ? null : current,
    );
  }, [replyTo, scope, selectedMessageId]);

  const startReply = useCallback((message: RoomMessage) => {
    if (message.deletedAt === null) setSelection({ scope, messageId: message.id });
  }, [scope]);

  const cancelReply = useCallback(() => {
    setSelection((current) => current?.scope === scope ? null : current);
  }, [scope]);

  return { replyTo, startReply, cancelReply };
}
