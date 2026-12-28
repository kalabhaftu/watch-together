import type { OperationContract } from './openapi-operation-contracts.js';

const binary = { type: 'string', format: 'binary' };

export const roomMediaPlaybackContracts: Record<string, OperationContract> = {
  'RoomMediaPlaybackController.playback': {
    response: binary,
    responseMediaType: ['video/mp4', 'video/webm'],
    supportsByteRanges: true,
    headers: [
      { name: 'Range', schema: { type: 'string' }, description: 'A single byte range.' },
      { name: 'If-Range', schema: { type: 'string' }, description: 'An ETag or HTTP date for the requested range.' },
    ],
    description: 'Streams the shared original to an authorized room member. A matching range returns 206; an invalid range returns 416.',
  },
  'RoomMediaPlaybackController.hlsMaster': {
    response: { type: 'string' }, responseMediaType: 'application/vnd.apple.mpegurl',
    description: 'Returns an authorized room media master playlist.',
  },
  'RoomMediaPlaybackController.hlsFile': {
    response: binary, responseMediaType: ['application/vnd.apple.mpegurl', 'audio/mp4', 'video/mp4'],
    description: 'Returns a validated room rendition playlist or an audio/video initialization or media segment. Access is checked for each request.',
  },
};
