import type { DirectMessagePeer } from '../../../packages/contracts/direct-messages';

export type DirectMessageFriend = DirectMessagePeer & { statusText: string | null };
