import { invoke } from '@tauri-apps/api/core';
import {
  readDiscoveryDetailResponse,
  readDiscoveryPage,
  type DiscoveryDetailResponse,
  type DiscoveryFilter,
  type DiscoveryPage,
} from '../../../packages/contracts/discovery';

export class DesktopDiscoveryRequestError extends Error {
  constructor(message: string, readonly status: number | null = null) {
    super(message);
    this.name = 'DesktopDiscoveryRequestError';
  }
}

function invalidResponse(): DesktopDiscoveryRequestError {
  return new DesktopDiscoveryRequestError('The discovery service returned an unexpected response.');
}

export function desktopDiscoveryErrorMessage(error: unknown): string {
  if (error instanceof DesktopDiscoveryRequestError) return error.message;

  if (typeof error === 'object' && error !== null && !Array.isArray(error)) {
    const record = error as Record<string, unknown>;
    const status = typeof record.status === 'number' ? record.status : null;
    if (status === 401 || record.code === 'unauthorized') {
      return 'Your sign-in has expired. Sign out from Account and sign back in to continue.';
    }
    if (status === 429 || record.code === 'rate_limited') {
      return 'Discovery is receiving too many requests. Try again shortly.';
    }
    if (record.code === 'api_not_configured') {
      return 'Set the shared API address in Account settings before using discovery.';
    }
  }

  return 'The discovery service is temporarily unavailable. Try again shortly.';
}

export async function loadDesktopTrendingDiscovery(
  page = 1,
  window: 'day' | 'week' = 'week',
): Promise<DiscoveryPage> {
  const value = await invoke<unknown>('desktop_discovery_trending', { page, window });
  const result = readDiscoveryPage(value);
  if (!result) throw invalidResponse();
  return result;
}

export async function searchDesktopDiscovery(
  query: string,
  mediaType: DiscoveryFilter,
  page = 1,
): Promise<DiscoveryPage> {
  const value = await invoke<unknown>('desktop_discovery_search', { query, mediaType, page });
  const result = readDiscoveryPage(value);
  if (!result) throw invalidResponse();
  return result;
}

export async function loadDesktopDiscoveryDetails(
  mediaType: 'movie' | 'tv',
  id: number,
): Promise<DiscoveryDetailResponse> {
  const value = await invoke<unknown>('desktop_discovery_details', { mediaType, id });
  const result = readDiscoveryDetailResponse(value);
  if (!result) throw invalidResponse();
  return result;
}
