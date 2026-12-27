'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { useViewer } from '@/app/viewer';
import { useDirectCalls } from './use-direct-calls';
import { DirectCallPanel } from './direct-call-panel';

type DirectCallsState = ReturnType<typeof useDirectCalls>;
const DirectCallsContext = createContext<DirectCallsState | null>(null);

export function useDirectCallContext() {
  return useContext(DirectCallsContext);
}

export function DirectCallsProvider({ children }: { children: ReactNode }) {
  const viewer = useViewer();
  const calls = useDirectCalls(viewer && !viewer.isGuest ? viewer.id : null);
  return <DirectCallsContext.Provider value={calls}>
    {children}
    {calls.controller && <DirectCallPanel calls={calls} userId={calls.controller.userId} />}
  </DirectCallsContext.Provider>;
}
