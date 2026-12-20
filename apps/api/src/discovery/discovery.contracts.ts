export type {
  DiscoveryDetail,
  DiscoveryDetailResponse,
  DiscoveryItem,
  DiscoveryMediaType,
  DiscoveryPage,
} from '../../../../packages/contracts/discovery.js';

export type TmdbImageConfiguration = {
  secureBaseUrl: string;
  posterSize: string;
  backdropSize: string;
  profileSize: string;
};

export type JsonObject = Record<string, unknown>;

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
