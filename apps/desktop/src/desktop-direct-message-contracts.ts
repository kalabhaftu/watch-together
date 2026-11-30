export type DirectMessagePerson = { id: string; username: string; displayName: string };

export type DirectMessageFriend = DirectMessagePerson & { statusText: string | null };

export type DirectMessageEntry = {
  id: string;
  conversationId: string;
  sequence: number;
  sender: { userId: string; username: string; displayName: string };
  content: string;
  createdAt: string;
};

export type DirectMessageSummary = {
  id: string;
  peer: DirectMessagePerson;
  lastMessage: null | { id: string; senderId: string; content: string; createdAt: string; sequence: number };
};

export type DirectMessagePage = {
  messages: DirectMessageEntry[];
  nextCursor: string | null;
  latestCursor: string;
};
