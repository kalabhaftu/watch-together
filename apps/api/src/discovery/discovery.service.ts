import { Injectable } from '@nestjs/common';
import { AuthRateLimiter } from '../auth/rate-limiter.js';
import {
  type DiscoveryDetailResponse,
  type DiscoveryMediaType,
  type DiscoveryPage,
} from './discovery.contracts.js';
import { mapDetail, mapPage } from './discovery.mapper.js';
import { mapDiscoveryGenres } from './discovery-genres.js';
import type { DiscoveryGenresResponse } from '../../../../packages/contracts/discovery.js';
import { TmdbClient } from './tmdb.client.js';

const USER_REQUESTS_PER_MINUTE = 60;
const GLOBAL_REQUESTS_PER_MINUTE = 600;

@Injectable()
export class DiscoveryService {
  constructor(
    private readonly tmdb: TmdbClient,
    private readonly rateLimiter: AuthRateLimiter,
  ) {}

  async trending(
    userId: string,
    page: number,
    window: 'day' | 'week',
  ): Promise<DiscoveryPage> {
    if (!this.tmdb.isAvailable()) return unavailablePage(page);
    this.consumeLimits(userId);
    const [payload, images] = await Promise.all([
      this.tmdb.trending(page, window),
      this.tmdb.getImageConfiguration(),
    ]);
    return mapPage(payload, page, 'all', images);
  }

  async search(
    userId: string,
    query: string,
    mediaType: 'all' | DiscoveryMediaType,
    page: number,
  ): Promise<DiscoveryPage> {
    if (!this.tmdb.isAvailable()) return unavailablePage(page);
    this.consumeLimits(userId);
    const [payload, images] = await Promise.all([
      this.tmdb.search(query, mediaType, page),
      this.tmdb.getImageConfiguration(),
    ]);
    return mapPage(payload, page, mediaType, images);
  }

  async genres(userId: string, mediaType: DiscoveryMediaType): Promise<DiscoveryGenresResponse> {
    if (!this.tmdb.isAvailable()) return { available: false, genres: [] };
    this.consumeLimits(userId);
    return mapDiscoveryGenres(await this.tmdb.genres(mediaType));
  }

  async byGenre(userId: string, mediaType: DiscoveryMediaType, genreId: number, page: number): Promise<DiscoveryPage> {
    if (!this.tmdb.isAvailable()) return unavailablePage(page);
    this.consumeLimits(userId);
    const [payload, images] = await Promise.all([
      this.tmdb.byGenre(mediaType, genreId, page),
      this.tmdb.getImageConfiguration(),
    ]);
    return mapPage(payload, page, mediaType, images);
  }

  async details(userId: string, mediaType: DiscoveryMediaType, id: number): Promise<DiscoveryDetailResponse> {
    if (!this.tmdb.isAvailable()) return { available: false, media: null };
    this.consumeLimits(userId);
    const payload = await this.tmdb.details(mediaType, id);
    if (!payload || payload.adult === true) return { available: true, media: null };
    const images = await this.tmdb.getImageConfiguration();
    return { available: true, media: mapDetail(payload, mediaType, images) };
  }

  private consumeLimits(userId: string): void {
    const windowMs = 60 * 1_000;
    this.rateLimiter.consume('discovery-user', userId, USER_REQUESTS_PER_MINUTE, windowMs);
    this.rateLimiter.consume('discovery-global', 'process', GLOBAL_REQUESTS_PER_MINUTE, windowMs);
  }
}

function unavailablePage(page: number): DiscoveryPage {
  return { available: false, page, totalPages: 0, results: [] };
}
