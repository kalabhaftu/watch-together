export {
  readAcceptedFriendResponse,
  readFriendBook,
  readFriendRequestResponse,
  normalizeFriendSearchQuery,
  readFriendSearchResponse,
  type Friend,
  type FriendBook,
  type FriendPresence,
  type FriendRequest,
  type FriendSearchResponse,
  type FriendSearchUser,
  type PublicFriendProfile,
} from '../../../../../packages/contracts/friends';

export class FriendsRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'FriendsRequestError';
    this.status = status;
  }
}

export async function friendsRequest(path: string, method: 'GET' | 'POST' | 'DELETE', body?: Record<string, string | null>): Promise<unknown> {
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
    throw new FriendsRequestError('The friends service could not be reached. Try again shortly.', 0);
  }

  if (response.status === 204) return null;
  let payload: unknown = null;
  try { payload = await response.json(); }
  catch {
    if (response.ok) throw new FriendsRequestError('The friends service returned an unexpected response.', 502);
  }
  if (!response.ok) {
    const message = typeof payload === 'object' && payload !== null && 'message' in payload && typeof payload.message === 'string'
      ? payload.message
      : 'The request could not be completed.';
    throw new FriendsRequestError(message, response.status);
  }
  return payload;
}
