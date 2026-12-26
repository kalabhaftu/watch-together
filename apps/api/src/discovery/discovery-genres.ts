import { ServiceUnavailableException } from '@nestjs/common';
import type { DiscoveryGenresResponse } from '../../../../packages/contracts/discovery.js';
import { isJsonObject, type JsonObject } from './discovery.contracts.js';

export function mapDiscoveryGenres(payload: JsonObject): DiscoveryGenresResponse {
  if (!Array.isArray(payload.genres) || payload.genres.length > 30) {
    throw new ServiceUnavailableException('Discovery provider is temporarily unavailable.');
  }
  const genres = new Map<number, string>();
  for (const entry of payload.genres) {
    if (!isJsonObject(entry) || typeof entry.id !== 'number' || !Number.isSafeInteger(entry.id) ||
      entry.id < 1 || entry.id > 2_147_483_647 || typeof entry.name !== 'string') continue;
    const name = entry.name.trim();
    if (!name || name.length > 80 || /[\u0000-\u001f\u007f-\u009f]/u.test(name)) continue;
    genres.set(entry.id, name);
  }
  return { available: true, genres: Array.from(genres, ([id, name]) => ({ id, name })) };
}
