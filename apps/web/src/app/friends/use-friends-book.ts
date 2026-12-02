'use client';

import { useFriendActions } from './use-friend-actions';
import { useFriendList } from './use-friend-list';

export function useFriendsBook() {
  const book = useFriendList();
  const actions = useFriendActions({ loadFriends: book.loadFriends, markSignedOut: book.markSignedOut });
  return { ...book, ...actions };
}
