import { invoke } from '@tauri-apps/api/core';
import {
  readAcceptedFriendResponse,
  readFriendBook,
  readFriendRequestResponse,
  type FriendBook,
  type FriendRequest,
} from '../../../packages/contracts/friends';

const INVALID_RESPONSE_MESSAGE = 'The friends service returned an unexpected response.';

function requireFriendBook(value: unknown): FriendBook {
  const book = readFriendBook(value);
  if (!book) throw new Error(INVALID_RESPONSE_MESSAGE);
  return book;
}

function requireFriendRequest(value: unknown): FriendRequest {
  const response = readFriendRequestResponse(value);
  if (!response) throw new Error(INVALID_RESPONSE_MESSAGE);
  return response.request;
}

function requireAcceptedFriend(value: unknown): void {
  if (!readAcceptedFriendResponse(value)) throw new Error(INVALID_RESPONSE_MESSAGE);
}

export async function listDesktopFriends(): Promise<FriendBook> {
  const response: unknown = await invoke('desktop_list_friends');
  return requireFriendBook(response);
}

export async function sendDesktopFriendRequest(username: string): Promise<FriendRequest> {
  const response: unknown = await invoke('desktop_send_friend_request', { username });
  return requireFriendRequest(response);
}

export async function acceptDesktopFriendRequest(requestId: string): Promise<void> {
  const response: unknown = await invoke('desktop_accept_friend_request', { requestId });
  requireAcceptedFriend(response);
}

export async function removeDesktopFriendRequest(requestId: string): Promise<void> {
  await invoke('desktop_remove_friend_request', { requestId });
}

export async function removeDesktopFriend(friendId: string): Promise<void> {
  await invoke('desktop_remove_friend', { friendId });
}

export function isDesktopUnauthorized(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const value = error as Record<string, unknown>;
  return value.status === 401 || value.code === 'unauthorized';
}

export function desktopErrorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The friends service could not complete the request. Try again.';
}
