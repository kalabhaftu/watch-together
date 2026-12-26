import type { RoomMessageReportReason } from '../../../packages/contracts/room-message-reports';

export const ROOM_MESSAGE_REPORT_LABELS: Record<RoomMessageReportReason, string> = {
  spam: 'Spam',
  harassment: 'Harassment',
  inappropriate: 'Inappropriate content',
  other: 'Other',
};
