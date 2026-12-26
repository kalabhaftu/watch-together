import type { RoomPlaybackActivityEvent } from '../../../../../../packages/contracts/room-playback-activity';
import type { ChatMessage } from './room-chat-contracts';

export type RoomChatTimelineItem =
  | { kind: 'message'; message: ChatMessage; orderTime: number }
  | { kind: 'activity'; event: RoomPlaybackActivityEvent; orderTime: number };

export function roomChatTimelineKey(item: RoomChatTimelineItem): string {
  return item.kind === 'message' ? `message:${item.message.id}` : `activity:${item.event.id}`;
}

export function mergeRoomChatTimeline(
  messages: readonly ChatMessage[], events: readonly RoomPlaybackActivityEvent[], chatHistoryExhausted: boolean,
): RoomChatTimelineItem[] {
  if (!messages.length && !chatHistoryExhausted) return [];
  const oldest = messages.reduce((time, message) => Math.min(time, Date.parse(message.createdAt)), Infinity);
  let previousMessageTime = -Infinity;
  const orderedMessages = [...messages].sort((a, b) => a.sequence - b.sequence);
  const messageItems = orderedMessages.map((message): RoomChatTimelineItem => {
    // Transaction timestamps can precede a lock wait. Keep sequence order when they move backwards.
    previousMessageTime = Math.max(previousMessageTime, Date.parse(message.createdAt));
    return { kind: 'message', message, orderTime: previousMessageTime };
  });
  const items: RoomChatTimelineItem[] = [
    ...messageItems,
    ...events.filter((event) => chatHistoryExhausted || Date.parse(event.createdAt) >= oldest)
      .map((event): RoomChatTimelineItem => ({ kind: 'activity', event, orderTime: Date.parse(event.createdAt) })),
  ];
  return items.sort((a, b) => {
    const time = a.orderTime - b.orderTime;
    if (time) return time;
    if (a.kind === 'message' && b.kind === 'message') return a.message.sequence - b.message.sequence;
    return roomChatTimelineKey(a).localeCompare(roomChatTimelineKey(b));
  });
}
