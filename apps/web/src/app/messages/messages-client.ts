export { isDirectMessageCursor, isDirectMessageUserId, isValidDirectMessageContent, readConversationFromResponse, readConversationList, readCreatedMessage, readMessagePage } from './messages-contracts';
export type { DirectMessage, DirectMessagePage, DirectMessageSummary, MessagePeer } from './messages-contracts';

export class DirectMessagesError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'DirectMessagesError';
    this.status = status;
  }
}

export async function directMessagesRequest(
  path: string,
  method: 'GET' | 'POST',
  body?: Record<string, string>,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new DirectMessagesError('Messages could not be reached. Try again shortly.', 0);
  }

  let payload: unknown = null;
  try { payload = await response.json(); }
  catch {
    if (response.ok) throw new DirectMessagesError('The messages service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
      ? payload.message
      : 'The request could not be completed.';
    throw new DirectMessagesError(message, response.status);
  }
  return payload;
}
