import { invoke } from '@tauri-apps/api/core';
import {
  isPersonalWatchlistRemovalResponse,
  readPersonalWatchlistItemResponse,
  readPersonalWatchlistItemsResponse,
  type PersonalWatchlistItem,
} from './desktop-personal-watchlist-contracts';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function invalidResponse(): Error {
  return new Error('The watchlist service returned an unexpected response.');
}

export function isUnauthorizedPersonalWatchlistError(error: unknown): boolean {
  if (!isRecord(error)) return false;
  return error.status === 401 || error.code === 'unauthorized';
}

export function personalWatchlistErrorMessage(error: unknown): string {
  if (isUnauthorizedPersonalWatchlistError(error)) {
    return 'Your sign-in has expired. Sign out from Account and sign back in to continue.';
  }
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (isRecord(error) && typeof error.message === 'string') return error.message;
  return 'The watchlist service could not complete the request. Try again.';
}

export async function listPersonalWatchlistItems(): Promise<PersonalWatchlistItem[]> {
  const result = await invoke<unknown>('desktop_list_personal_watchlist');
  const items = readPersonalWatchlistItemsResponse(result);
  if (!items) throw invalidResponse();
  return items;
}

export async function addPersonalWatchlistItem(sourceUrl: string, title: string | null): Promise<PersonalWatchlistItem> {
  const result = await invoke<unknown>('desktop_add_personal_watchlist_item', { sourceUrl, title });
  const item = readPersonalWatchlistItemResponse(result);
  if (!item) throw invalidResponse();
  return item;
}

export async function removePersonalWatchlistItem(itemId: string): Promise<void> {
  const result = await invoke<unknown>('desktop_remove_personal_watchlist_item', { itemId });
  if (!isPersonalWatchlistRemovalResponse(result)) throw invalidResponse();
}

export async function openPersonalWatchlistSource(sourceUrl: string): Promise<void> {
  await invoke('desktop_open_personal_watchlist_url', { sourceUrl });
}
