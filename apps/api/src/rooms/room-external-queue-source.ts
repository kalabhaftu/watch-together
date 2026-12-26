import { BadRequestException } from '@nestjs/common';
import { readExternalQueueSource } from '../../../../packages/contracts/external-queue-source.js';
import { cleanTitle, validatePlayableSourceUrl } from './playback-validation.js';
import { isRoomMediaPlaybackUrl } from './room-media-url.js';

export function prepareExternalQueueSource(input: { sourceUrl: string; title?: string }): { sourceUrl: string; title: string } {
  const sourceUrl = validatePlayableSourceUrl(input.sourceUrl);
  if (isRoomMediaPlaybackUrl(sourceUrl)) {
    throw new BadRequestException('Private media must be shared through the room media endpoint.');
  }
  const url = new URL(sourceUrl);
  const title = cleanTitle(input.title, url).replace(/[\u0000-\u001f\u007f]/gu, '').trim() || url.hostname;
  if (!readExternalQueueSource({ sourceUrl, title }, process.env.NODE_ENV === 'development')) {
    throw new BadRequestException('The normalized source URL or title is invalid.');
  }
  return { sourceUrl, title };
}
