import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { isJsonObject, type JsonObject, type TmdbImageConfiguration } from './discovery.contracts.js';

const API_BASE = 'https://api.themoviedb.org/3';
const REQUEST_TIMEOUT_MS = 5_000;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const IMAGE_CONFIGURATION_TTL_MS = 6 * 60 * 60 * 1_000;
const PROVIDER_UNAVAILABLE = 'Discovery provider is temporarily unavailable.';

type CachedImageConfiguration = { expiresAt: number; value: TmdbImageConfiguration };
type ProviderResult = { value: JsonObject | null; notFound: boolean };

/** Makes bounded requests to fixed TMDB v3 endpoints. Movie metadata is never cached. */
@Injectable()
export class TmdbClient {
  private imageConfiguration: CachedImageConfiguration | null = null;
  private imageConfigurationRequest: Promise<TmdbImageConfiguration> | null = null;

  isAvailable(): boolean {
    return this.accessToken() !== null;
  }

  async trending(page: number, window: 'day' | 'week'): Promise<JsonObject> {
    const result = await this.request(`/trending/all/${window}`, { page: String(page) });
    if (!result.value) throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
    return result.value;
  }

  async search(query: string, mediaType: 'all' | 'movie' | 'tv', page: number): Promise<JsonObject> {
    const endpoint = mediaType === 'all' ? '/search/multi' : `/search/${mediaType}`;
    const result = await this.request(endpoint, {
      query,
      include_adult: 'false',
      language: 'en-US',
      page: String(page),
    });
    if (!result.value) throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
    return result.value;
  }

  async genres(mediaType: 'movie' | 'tv'): Promise<JsonObject> {
    const result = await this.request(`/genre/${mediaType}/list`, { language: 'en-US' });
    if (!result.value) throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
    return result.value;
  }

  async byGenre(mediaType: 'movie' | 'tv', genreId: number, page: number): Promise<JsonObject> {
    const result = await this.request(`/discover/${mediaType}`, {
      include_adult: 'false',
      language: 'en-US',
      page: String(page),
      sort_by: 'popularity.desc',
      with_genres: String(genreId),
      ...(mediaType === 'movie' ? { include_video: 'false' } : {}),
    });
    if (!result.value) throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
    return result.value;
  }

  async details(mediaType: 'movie' | 'tv', id: number): Promise<JsonObject | null> {
    const result = await this.request(`/${mediaType}/${id}`, {
      append_to_response: 'credits,videos',
      language: 'en-US',
    });
    return result.notFound ? null : result.value;
  }

  async getImageConfiguration(): Promise<TmdbImageConfiguration> {
    const cached = this.imageConfiguration;
    if (cached && cached.expiresAt > Date.now()) return cached.value;
    if (this.imageConfigurationRequest) return this.imageConfigurationRequest;

    this.imageConfigurationRequest = this.loadImageConfiguration();
    try {
      const value = await this.imageConfigurationRequest;
      this.imageConfiguration = { value, expiresAt: Date.now() + IMAGE_CONFIGURATION_TTL_MS };
      return value;
    } finally {
      this.imageConfigurationRequest = null;
    }
  }

  private async loadImageConfiguration(): Promise<TmdbImageConfiguration> {
    const result = await this.request('/configuration');
    const images = result.value?.images;
    if (!isJsonObject(images)) throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);

    const baseUrl = images.secure_base_url;
    const base = typeof baseUrl === 'string' ? safeImageBase(baseUrl) : null;
    const posterSizes = stringList(images.poster_sizes);
    const backdropSizes = stringList(images.backdrop_sizes);
    const profileSizes = stringList(images.profile_sizes);
    if (!base || !posterSizes || !backdropSizes || !profileSizes) {
      throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
    }

    return {
      secureBaseUrl: base,
      posterSize: chooseSize(posterSizes, ['w500', 'w780', 'w342', 'w185', 'original']),
      backdropSize: chooseSize(backdropSizes, ['w780', 'w1280', 'w300', 'original']),
      profileSize: chooseSize(profileSizes, ['w185', 'h632', 'w45', 'original']),
    };
  }

  private async request(path: string, query: Record<string, string> = {}): Promise<ProviderResult> {
    const token = this.accessToken();
    if (!token) throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);

    // Paths are assembled only by the methods above; callers cannot provide a host or full URL.
    const url = new URL(`${API_BASE}${path}`);
    for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: { accept: 'application/json', authorization: `Bearer ${token}` },
        cache: 'no-store',
        redirect: 'error',
        signal: controller.signal,
      });
      if (response.status === 404) return { value: null, notFound: true };
      if (!response.ok) throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);

      const declaredLength = response.headers.get('content-length');
      if (declaredLength && Number(declaredLength) > MAX_JSON_BYTES) {
        throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
      }
      const text = await readBoundedBody(response, MAX_JSON_BYTES);
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
      }
      if (!isJsonObject(parsed)) throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
      return { value: parsed, notFound: false };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
    } finally {
      clearTimeout(timeout);
    }
  }

  private accessToken(): string | null {
    const token = process.env.TMDB_API_READ_ACCESS_TOKEN?.trim();
    if (!token || token.length > 4_096 || /[\r\n]/.test(token)) return null;
    return token;
  }
}

async function readBoundedBody(response: Response, maximumBytes: number): Promise<string> {
  if (!response.body) throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maximumBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ServiceUnavailableException(PROVIDER_UNAVAILABLE);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

function safeImageBase(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (
      parsed.protocol !== 'https:' ||
      parsed.hostname !== 'image.tmdb.org' ||
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      !parsed.pathname.startsWith('/t/p/')
    ) return null;
    return `${parsed.origin}${parsed.pathname.endsWith('/') ? parsed.pathname : `${parsed.pathname}/`}`;
  } catch {
    return null;
  }
}

function stringList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > 32) return null;
  const sizes = value.filter((item): item is string =>
    typeof item === 'string' && /^(?:w\d{1,4}|h\d{1,4}|original)$/.test(item),
  );
  return sizes.length === value.length ? sizes : null;
}

function chooseSize(available: string[], preferred: string[]): string {
  return preferred.find((size) => available.includes(size)) ?? available[0]!;
}
