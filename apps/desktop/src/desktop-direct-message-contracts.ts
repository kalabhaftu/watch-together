import type { DirectMessagePeer } from '../../../packages/contracts/direct-messages';

export type DirectMessageFriend = Omit<DirectMessagePeer, 'isDeleted'> & { statusText: string | null };
