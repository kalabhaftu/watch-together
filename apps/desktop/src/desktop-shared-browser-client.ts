import { invoke } from '@tauri-apps/api/core';
import {
  readSharedBrowserSessionResponse, type SharedBrowserSession, type SharedBrowserScreenPreset,
} from '../../../packages/contracts/shared-browser';

function readSession(value: unknown, roomId: string, sessionId?: string): SharedBrowserSession | null {
  const response = readSharedBrowserSessionResponse(value);
  if (!response || (response.session && (response.session.roomId !== roomId.toLowerCase() ||
    (sessionId !== undefined && response.session.id !== sessionId.toLowerCase())))) {
    throw new Error('The shared browser returned invalid session details.');
  }
  return response.session;
}

export async function loadDesktopSharedBrowser(roomId: string) {
  return readSession(await invoke('desktop_get_shared_browser', { roomId }), roomId);
}

export async function startDesktopSharedBrowser(roomId: string, requestId: string, screen?: SharedBrowserScreenPreset) {
  const session = readSession(await invoke('desktop_start_shared_browser', {
    roomId, requestId, ...(screen ? { screen } : {}),
  }), roomId);
  if (!session) throw new Error('The shared browser did not start.');
  return session;
}

export async function stopDesktopSharedBrowser(roomId: string, sessionId: string) {
  const session = readSession(await invoke('desktop_stop_shared_browser', { roomId, sessionId }), roomId, sessionId);
  if (!session || session.status !== 'ended') throw new Error('The shared browser stop was not confirmed.');
  return session;
}

export async function setDesktopSharedBrowserController(
  roomId: string, session: SharedBrowserSession, targetUserId: string | null,
) {
  const result = readSession(await invoke('desktop_set_shared_browser_controller', {
    roomId, sessionId: session.id, targetUserId, expectedRevision: session.revision,
  }), roomId, session.id);
  if (!result) throw new Error('The controller change was not confirmed.');
  return result;
}
