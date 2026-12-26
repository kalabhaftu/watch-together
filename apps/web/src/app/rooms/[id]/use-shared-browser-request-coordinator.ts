import { useMemo, useRef } from 'react';

/** Prevent an older status response from replacing a newer session action. */
export function useSharedBrowserRequestCoordinator() {
  const state = useRef({ version: 0, refreshing: false, mutating: false });
  return useMemo(() => ({
    reset() {
      state.current.version += 1;
      state.current.refreshing = false;
      state.current.mutating = false;
    },
    beginRefresh(silent: boolean) {
      if (state.current.mutating || (silent && state.current.refreshing)) return null;
      state.current.refreshing = true;
      return ++state.current.version;
    },
    finishRefresh(version: number) {
      if (state.current.version === version) state.current.refreshing = false;
    },
    beginMutation() {
      if (state.current.mutating) return null;
      state.current.mutating = true;
      state.current.refreshing = false;
      return ++state.current.version;
    },
    finishMutation(version: number) {
      if (state.current.version === version) state.current.mutating = false;
    },
    isCurrent(version: number) { return state.current.version === version; },
  }), []);
}
