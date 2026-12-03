import { invoke } from '@tauri-apps/api/core';
import {
  readAccountSessionMutation,
  readAccountSessionsResponse,
  type AccountSessionsResponse,
} from '../../../packages/contracts/account-sessions';

export async function listDesktopAccountSessions(): Promise<AccountSessionsResponse> {
  const result = await invoke<unknown>('desktop_list_account_sessions');
  const response = readAccountSessionsResponse(result);
  if (!response) throw new Error('The account service returned an unexpected session list.');
  return response;
}

export async function revokeDesktopAccountSession(sessionId: string): Promise<void> {
  if (!readAccountSessionMutation({ sessionId })) {
    throw new Error('The session identifier is invalid.');
  }
  const result = await invoke<unknown>('desktop_revoke_account_session', { sessionId });
  expectNoContent(result);
}

export async function revokeOtherDesktopAccountSessions(): Promise<void> {
  const result = await invoke<unknown>('desktop_revoke_other_account_sessions');
  expectNoContent(result);
}

function expectNoContent(result: unknown): void {
  if (result !== null) throw new Error('The account service returned an unexpected response.');
}
