export type RoomMessageView = {
  id: string;
  roomId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: Date;
};

export type RoomMessagePage = {
  messages: RoomMessageView[];
  nextCursor: string | null;
  latestCursor: string;
};

export type RoomMessagePageInput = {
  cursor?: string;
  after?: string;
  limit: number;
};
