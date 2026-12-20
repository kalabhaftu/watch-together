import { isDirectMessageUserId } from '../../../../../packages/contracts/direct-messages';

export function messageLoginLink(userId?: string | null) {
  const destination = userId && isDirectMessageUserId(userId) ? `/messages?userId=${userId}` : '/messages';
  return `/login?next=${encodeURIComponent(destination)}`;
}
