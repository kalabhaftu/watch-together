import type { MessageAttachment } from '../../../../packages/contracts/message-attachments.js';
import type { RoomMessageReplyPreview } from '../../../../packages/contracts/room-messages.js';

export type RoomMessageView = {
  id: string;
  roomId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: Date;
  editedAt: Date | null;
  deletedAt: Date | null;
  replyTo: RoomMessageReplyPreview | null;
  attachments: MessageAttachment[];
};

export type StoredRoomMessageView = Omit<RoomMessageView, 'replyTo' | 'attachments'> & { replyToMessageId: string | null };

export type RoomMessagePage = {
  messages: RoomMessageView[];
  nextCursor: string | null;
  latestCursor: string;
};

export type RoomMessagePageInput = {
  cursor?: string;
  after?: string;
  ids?: string[];
  limit: number;
};

export type RoomMessageSearchPage = {
  messages: RoomMessageView[];
  nextCursor: string | null;
};
