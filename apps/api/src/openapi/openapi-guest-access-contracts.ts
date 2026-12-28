import type { ApiSchema, OperationContract } from './openapi-operation-contracts.js';
import { playbackResponse } from './openapi-playback-contracts.js';
import { providerSearchContracts } from './openapi-provider-search-contracts.js';
import { roomContracts } from './openapi-room-contracts.js';

function object(properties: Record<string, ApiSchema>, required = Object.keys(properties)): ApiSchema {
  return { type: 'object', properties, required, additionalProperties: false };
}

const uuid = { type: 'string', format: 'uuid' };
const revision = { type: 'integer', minimum: 0, maximum: Number.MAX_SAFE_INTEGER };
const requestId = { type: 'string', format: 'uuid', pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-4[0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$' };
const command = (name: string, extra: Record<string, ApiSchema> = {}): ApiSchema => object({
  expectedRevision: revision, command: { type: 'string', enum: [name] }, requestId, ...extra,
}, ['expectedRevision', 'command', ...Object.keys(extra)]);

// Guest views expose URL sources only. Local-file sources are withheld by the service.
const guestPlayback = {
  ...object({
    roomId: uuid, revision, streamSessionId: { ...uuid, nullable: true },
    source: object({ kind: { type: 'string', enum: ['url'] }, url: { type: 'string', format: 'uri', maxLength: 2048 } }),
    title: { type: 'string', minLength: 1, maxLength: 120 }, positionMs: { type: 'integer', minimum: 0 },
    isPlaying: { type: 'boolean' }, playbackRate: { type: 'number' }, loop: { type: 'boolean' },
    currentQueueItemId: { ...uuid, nullable: true }, updatedAt: { type: 'string', format: 'date-time' },
  }),
  nullable: true,
};

export const guestAccessContracts: Record<string, OperationContract> = {
  'RoomGuestAccessController.join': {
    body: object({
      token: { type: 'string', writeOnly: true, pattern: '^(?:[A-Za-z0-9_-]{12}|[A-Za-z0-9_-]{21}[AQgw]|[A-Za-z0-9_-]{43})$' },
      password: { type: 'string', minLength: 1, maxLength: 128, writeOnly: true },
    }, ['token']),
    response: object({ roomId: uuid }),
    description: 'Redeems a guest-enabled invitation and sets an HttpOnly guest session cookie.',
  },
  'RoomGuestAccessController.get': {
    response: object({
      room: object({ id: uuid, name: { type: 'string', maxLength: 160 }, coverRevision: { type: 'integer', minimum: 1, maximum: 2147483647, nullable: true } }),
      playback: guestPlayback, sourceUnavailable: { type: 'boolean' }, canControlPlayback: { type: 'boolean' },
      youTubeVideoId: { type: 'string', pattern: '^[A-Za-z0-9_-]{11}$', nullable: true },
      serverTime: { type: 'string', format: 'date-time' },
    }),
  },
  'RoomGuestAccessController.playbackCommand': {
    body: { oneOf: [
      command('play'), command('pause'),
      command('seek', { positionMs: { type: 'integer', minimum: 0, maximum: 604800000 } }),
      command('rate', { playbackRate: { type: 'number', minimum: 0.25, maximum: 2 } }),
    ] },
    response: playbackResponse,
    description: 'Applies a revision-checked command when guest playback control is enabled.',
  },
  'RoomGuestAccessController.promote': {
    noBody: true, response: roomContracts['RoomsController.join']!.response,
    description: 'Promotes an invited guest with an authenticated account to a room member.',
  },
  'RoomGuestAccessController.checkYouTube': {
    response: providerSearchContracts['YouTubePlaybackEligibilityController.check']!.response,
  },
  'RoomGuestAccessController.cover': {
    response: { type: 'string', format: 'binary' }, responseMediaType: 'image/png',
  },
};
