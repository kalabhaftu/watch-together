import type { MessageAttachment } from '../../../../../../packages/contracts/message-attachments';

export type RoomChatAttachmentDraft = {
  key: string;
  file: File;
  uploaded: MessageAttachment | null;
};
