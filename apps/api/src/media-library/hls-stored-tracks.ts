import { InternalServerErrorException } from '@nestjs/common';
import { isMediaProcessingAudioTracks } from '../../../../packages/contracts/media-processing.js';

export function storedAudioTracks(value: unknown, audioCodec: string | null) {
  if (value === null) return {};
  if (audioCodec !== 'aac' || !isMediaProcessingAudioTracks(value)) {
    throw new InternalServerErrorException('Media rendition audio metadata is invalid.');
  }
  return { audioTracks: value };
}
