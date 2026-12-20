import { invoke } from '@tauri-apps/api/core';
import {
  catalogWatchlistTitle,
  tmdbCatalogUrl,
  type DiscoveryItem,
} from '../../../packages/contracts/discovery';
import {
  addPersonalWatchlistItem,
  openPersonalWatchlistSource,
} from './desktop-personal-watchlist-client';

type RoomWatchlistItem = {
  id: string;
  roomId: string;
  sourceUrl: string;
  title: string;
  addedByUserId: string;
  addedAt: string;
};

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readAddedRoomItem(value: unknown, roomId: string, sourceUrl: string, title: string): RoomWatchlistItem | null {
  if (!isRecord(value) || Object.keys(value).length !== 1 || !isRecord(value.item)) return null;
  const item = value.item;
  if (
    Object.keys(item).length !== 6 ||
    typeof item.id !== 'string' || !UUID_PATTERN.test(item.id) ||
    typeof item.roomId !== 'string' || item.roomId.toLowerCase() !== roomId.toLowerCase() ||
    typeof item.addedByUserId !== 'string' || !UUID_PATTERN.test(item.addedByUserId) ||
    item.sourceUrl !== sourceUrl || item.title !== title ||
    typeof item.addedAt !== 'string' || item.addedAt.length > 40 || !Number.isFinite(Date.parse(item.addedAt))
  ) return null;
  return {
    id: item.id,
    roomId: item.roomId,
    sourceUrl: item.sourceUrl,
    title: item.title,
    addedByUserId: item.addedByUserId,
    addedAt: item.addedAt,
  };
}

function invalidWatchlistResponse(): Error {
  return new Error('The watchlist service returned an unexpected response.');
}

export function discoveryCatalogUrl(media: DiscoveryItem): string {
  return tmdbCatalogUrl(media.mediaType, media.id);
}

export async function saveDiscoveryToPersonalWatchlist(media: DiscoveryItem): Promise<void> {
  await addPersonalWatchlistItem(discoveryCatalogUrl(media), catalogWatchlistTitle(media.title));
}

export async function saveDiscoveryToRoomWatchlist(roomId: string, media: DiscoveryItem): Promise<void> {
  const sourceUrl = discoveryCatalogUrl(media);
  const title = catalogWatchlistTitle(media.title);
  const result = await invoke<unknown>('desktop_add_watchlist_item', {
    roomId,
    sourceUrl,
    title,
  });
  if (!readAddedRoomItem(result, roomId, sourceUrl, title)) throw invalidWatchlistResponse();
}

export async function openDiscoveryCatalog(media: DiscoveryItem): Promise<void> {
  await openPersonalWatchlistSource(discoveryCatalogUrl(media));
}

export async function openDiscoveryTrailer(videoKey: string): Promise<void> {
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoKey)) throw new Error('This trailer link is invalid.');
  await openPersonalWatchlistSource(`https://www.youtube.com/watch?v=${videoKey}`);
}
