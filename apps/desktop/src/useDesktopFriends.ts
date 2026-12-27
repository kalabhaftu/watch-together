import { useCallback, useRef } from 'react';
import { useDesktopFriendActions } from './useDesktopFriendActions';
import { useDesktopFriendList } from './useDesktopFriendList';

export function useDesktopFriends() {
  const actionInFlightRef = useRef(false);
  const list = useDesktopFriendList(actionInFlightRef);
  const actions = useDesktopFriendActions({
    actionInFlightRef,
    applyBookUpdate: list.applyBookUpdate,
    loadFriends: list.loadFriends,
    markSignedOut: list.markSignedOut,
  });
  const loadFriends = useCallback((initial = false) => {
    actions.clearError();
    return list.loadFriends(initial);
  }, [actions.clearError, list.loadFriends]);

  return {
    ...list,
    ...actions,
    loadFriends,
    error: list.error || actions.error,
    errorAnnouncedByToast: !list.error && Boolean(actions.error),
  };
}
