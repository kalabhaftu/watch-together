import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

const object = (properties: Record<string, ApiSchema>): ApiSchema =>
  ({ type: 'object', properties, required: Object.keys(properties), additionalProperties: false });
const id = { type: 'integer', minimum: 1, maximum: 2147483647 };
const count = { type: 'integer', minimum: 0, maximum: 2147483647 };
const mediaType = { type: 'string', enum: ['movie', 'tv'] };
const image = { type: 'string', format: 'uri', maxLength: 2048, nullable: true };
const genre = object({ id, name: { type: 'string', minLength: 1, maxLength: 80 } });
const itemProperties = {
  id, mediaType, title: { type: 'string', minLength: 1, maxLength: 300 },
  overview: { type: 'string', maxLength: 4000 }, posterUrl: image, backdropUrl: image,
  releaseDate: { type: 'string', format: 'date', nullable: true },
  genreIds: { type: 'array', maxItems: 30, items: id },
  rating: { type: 'number', minimum: 0, maximum: 10, nullable: true }, voteCount: count,
};
const runtime = { type: 'integer', minimum: 1, maximum: 1440, nullable: true };
const detail = object({
  ...itemProperties, genres: { type: 'array', maxItems: 30, items: genre },
  cast: { type: 'array', maxItems: 12, items: object({
    id, name: { type: 'string', minLength: 1, maxLength: 120 },
    character: { type: 'string', maxLength: 160, nullable: true }, profileUrl: image,
  }) },
  trailer: { ...object({ name: { type: 'string', maxLength: 160 }, key: { type: 'string', pattern: '^[A-Za-z0-9_-]{11}$' } }), nullable: true },
  runtimeMinutes: runtime, seasons: { type: 'integer', minimum: 0, maximum: 500, nullable: true },
  episodeRuntimeMinutes: runtime,
});
const page = object({
  available: { type: 'boolean' }, page: { type: 'integer', minimum: 1, maximum: 500 },
  totalPages: { type: 'integer', minimum: 0, maximum: 500 },
  results: { type: 'array', maxItems: 20, items: object(itemProperties) },
});
const pageQuery = { name: 'page', schema: { type: 'integer', minimum: 1, maximum: 500, default: 1 } };

export const discoveryContracts: Record<string, OperationContract> = {
  'DiscoveryController.trending': {
    query: [pageQuery, { name: 'window', schema: { type: 'string', enum: ['day', 'week'], default: 'week' } }], response: page,
  },
  'DiscoveryController.search': {
    query: [
      { name: 'query', required: true, schema: { type: 'string', minLength: 1, maxLength: 120 } },
      { name: 'mediaType', schema: { type: 'string', enum: ['all', 'movie', 'tv'], default: 'all' } }, pageQuery,
    ], response: page,
  },
  'DiscoveryController.genres': {
    query: [{ name: 'mediaType', required: true, schema: mediaType }],
    response: object({ available: { type: 'boolean' }, genres: { type: 'array', maxItems: 30, items: genre } }),
  },
  'DiscoveryController.browse': {
    query: [
      { name: 'mediaType', required: true, schema: mediaType }, { name: 'genreId', required: true, schema: id }, pageQuery,
    ], response: page,
  },
  'DiscoveryController.details': {
    response: object({ available: { type: 'boolean' }, media: { ...detail, nullable: true } }),
    description: 'The mediaType path parameter must be movie or tv. The id must be a positive 32-bit integer.',
  },
};
