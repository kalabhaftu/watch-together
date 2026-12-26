import { invoke } from '@tauri-apps/api/core';
import {
  readDiscoveryGenres, readDiscoveryPage,
  type DiscoveryGenresResponse, type DiscoveryMediaType, type DiscoveryPage,
} from '../../../packages/contracts/discovery';
import { DesktopDiscoveryRequestError } from './desktop-discovery-client';

export async function loadDesktopDiscoveryGenres(mediaType: DiscoveryMediaType): Promise<DiscoveryGenresResponse> {
  const result = readDiscoveryGenres(await invoke<unknown>('desktop_discovery_genres', { mediaType }));
  if (!result) throw new DesktopDiscoveryRequestError('The genre list returned an unexpected response.');
  return result;
}

export async function browseDesktopDiscoveryGenre(
  mediaType: DiscoveryMediaType, genreId: number, page: number,
): Promise<DiscoveryPage> {
  const result = readDiscoveryPage(await invoke<unknown>('desktop_browse_discovery_genre', { mediaType, genreId, page }));
  if (!result || result.page !== page || result.results.some((item) => item.mediaType !== mediaType)) {
    throw new DesktopDiscoveryRequestError('The genre results returned an unexpected response.');
  }
  return result;
}
