import { readAccountSessionsResponse, type AccountSessionsResponse } from '../../../../../packages/contracts/account-sessions';
import { AuthRequestError, authRequest } from '../auth-client';

export async function listAccountSessions(): Promise<AccountSessionsResponse> {
  const result = await authRequest('sessions', 'GET');
  const response = readAccountSessionsResponse(result);
  if (!response) throw new AuthRequestError('The account service returned an unexpected session list.', 502);
  return response;
}

export async function revokeAccountSession(sessionId: string): Promise<void> {
  await expectEmptyResponse(authRequest('sessions', 'PATCH', { sessionId }));
}

export async function revokeOtherAccountSessions(): Promise<void> {
  await expectEmptyResponse(authRequest('sessions', 'PATCH', { revokeOtherSessions: true }));
}

async function expectEmptyResponse(request: Promise<unknown>): Promise<void> {
  const result = await request;
  if (result !== null) throw new AuthRequestError('The account service returned an unexpected response.', 502);
}
