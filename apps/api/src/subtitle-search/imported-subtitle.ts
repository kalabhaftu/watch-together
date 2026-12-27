import { InternalServerErrorException } from '@nestjs/common';
import type { SubtitleSearchDownloadResponse } from '../../../../packages/contracts/subtitle-search.js';
import { readSharedSubtitleInput } from '../../../../packages/contracts/subtitles.js';

export function importedSubtitleInput(download: SubtitleSearchDownloadResponse) {
  const input = readSharedSubtitleInput({
    language: download.language,
    label: `OpenSubtitles (${download.language.toUpperCase()})`,
    content: download.content,
  });
  if (!input) throw new InternalServerErrorException('The downloaded subtitle could not be imported.');
  return input;
}
