import { MAX_YOUTUBE_SEARCH_RESULTS } from '../../../../packages/contracts/youtube-search.js';
import { YOUTUBE_PLAYLIST_PAGE_SIZE } from '../../../../packages/contracts/youtube-playlist.js';
import {
  MAX_SUBTITLE_SEARCH_FILES, MAX_SUBTITLE_SEARCH_PAGE, MAX_SUBTITLE_SEARCH_RESULTS,
} from '../../../../packages/contracts/subtitle-search.js';
import { MAX_SHARED_SUBTITLE_BYTES } from '../../../../packages/contracts/media-library.js';
import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';

function object(properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema {
  return { type: 'object', properties, required, additionalProperties: false };
}

function choice(...values: string[]): ApiSchema {
  return { type: 'string', enum: values };
}

const videoId = { type: 'string', pattern: '^[A-Za-z0-9_-]{11}$' };
const playlistId = { type: 'string', pattern: '^[A-Za-z0-9_-]{10,128}$' };
const pageToken = { type: 'string', pattern: '^[A-Za-z0-9_+=/-]{1,512}$' };
const language = { type: 'string', pattern: '^[a-z]{2,3}(-[a-z]{2})?$' };
const ticket = { type: 'string', maxLength: 256, pattern: '^[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]{43}$' };
const title = { type: 'string', minLength: 1, maxLength: 120 };
const video = object({ videoId, title });
const searchVideo = object({ videoId, title, channelTitle: title }, ['videoId', 'title']);
const youtubeSearch = {
  oneOf: [
    object({ status: choice('available'), items: { type: 'array', maxItems: MAX_YOUTUBE_SEARCH_RESULTS, items: searchVideo } }),
    object({ status: choice('unavailable'), reason: choice('not-configured', 'provider-error') }),
  ],
};
const youtubePlaylist = {
  oneOf: [
    object({
      status: choice('available'), playlistId,
      items: { type: 'array', maxItems: YOUTUBE_PLAYLIST_PAGE_SIZE, items: video },
      nextPageToken: { ...pageToken, nullable: true },
    }),
    object({ status: choice('unavailable'), reason: choice('not-configured', 'provider-error', 'not-found') }),
  ],
};
const eligibility = {
  oneOf: [
    object({ status: choice('allowed') }),
    object({ status: choice('blocked'), reason: choice('made-for-kids', 'embedding-disabled', 'video-unavailable') }),
    object({ status: choice('unavailable'), reason: choice('not-configured', 'provider-error') }),
  ],
};
const subtitleFile = object({
  id: { type: 'integer', minimum: 1, maximum: 2_147_483_647 },
  name: { type: 'string', minLength: 1, maxLength: 160 },
  part: { type: 'integer', minimum: 1, maximum: 1000 },
});
const subtitleItem = object({
  id: { type: 'string', pattern: '^[1-9][0-9]{0,11}$' }, language,
  release: { type: 'string', minLength: 1, maxLength: 160 },
  title: { type: 'string', minLength: 1, maxLength: 160 },
  year: { type: 'integer', minimum: 1800, maximum: 2200, nullable: true },
  downloadCount: { type: 'integer', minimum: 0, maximum: 2_147_483_647 },
  hearingImpaired: { type: 'boolean' },
  files: { type: 'array', maxItems: MAX_SUBTITLE_SEARCH_FILES, items: subtitleFile },
  downloadToken: { ...ticket, nullable: true, description: 'Account-bound selection token for eligible single-part results.' },
});

export const providerSearchContracts: Record<string, OperationContract> = {
  'YouTubeSearchController.find': {
    query: [{ name: 'q', required: true, schema: { type: 'string', minLength: 2, maxLength: 100 } }],
    response: youtubeSearch, description: 'Searches embeddable videos for the room owner.',
  },
  'YouTubeSearchController.feed': {
    response: youtubeSearch, description: 'Returns a bounded popular-video feed for the room owner.',
  },
  'YouTubePlaylistController.browse': {
    query: [{ name: 'pageToken', schema: pageToken, description: 'Continuation token from the previous page.' }],
    response: youtubePlaylist, description: 'Browses a playlist for the room owner.',
  },
  'YouTubePlaybackEligibilityController.check': {
    response: eligibility, description: 'Checks embedding eligibility for the room’s current YouTube source.',
  },
  'SubtitleSearchController.search': {
    query: [
      { name: 'query', required: true, schema: { type: 'string', minLength: 2, maxLength: 120 } },
      { name: 'language', schema: { ...language, default: 'en' } },
      { name: 'page', schema: { type: 'integer', minimum: 1, maximum: MAX_SUBTITLE_SEARCH_PAGE, default: 1 } },
    ],
    response: object({
      items: { type: 'array', maxItems: MAX_SUBTITLE_SEARCH_RESULTS, items: subtitleItem },
      page: { type: 'integer', minimum: 1, maximum: MAX_SUBTITLE_SEARCH_PAGE },
      totalPages: { type: 'integer', minimum: 1, maximum: MAX_SUBTITLE_SEARCH_PAGE },
    }),
  },
  'SubtitleSearchController.download': {
    body: object({ fileId: { type: 'integer', minimum: 1, maximum: 2_147_483_647 }, token: { ...ticket, writeOnly: true } }),
    response: object({
      fileId: { type: 'integer', minimum: 1, maximum: 2_147_483_647 },
      fileName: { type: 'string', maxLength: 160 }, language,
      content: { type: 'string', maxLength: MAX_SHARED_SUBTITLE_BYTES, description: 'Validated text-only WebVTT.' },
    }),
    description: 'Downloads a selected subtitle using the account-bound token from search.',
  },
};
