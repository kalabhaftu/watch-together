import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';

// Native registration is process-wide. Serialize changes across room lifetimes.
let operations: Promise<void> = Promise.resolve();

function enqueue(command: 'desktop_start_global_ptt' | 'desktop_stop_global_ptt', sessionId?: string): Promise<void> {
  const operation = operations.catch(() => undefined).then(() => invoke<void>(command, sessionId ? { sessionId } : undefined));
  operations = operation.catch(() => undefined);
  return operation;
}

export function startDesktopGlobalPtt(sessionId: string): Promise<void> {
  return enqueue('desktop_start_global_ptt', sessionId);
}

export function stopDesktopGlobalPtt(): Promise<void> {
  return enqueue('desktop_stop_global_ptt');
}

export function listenDesktopGlobalPtt(sessionId: string, onPressed: (pressed: boolean) => void): Promise<UnlistenFn> {
  return listen<unknown>('desktop-global-ptt', ({ payload }) => {
    if (payload && typeof payload === 'object' && 'sessionId' in payload && payload.sessionId === sessionId &&
      'pressed' in payload && typeof payload.pressed === 'boolean') {
      onPressed(payload.pressed);
    }
  });
}
