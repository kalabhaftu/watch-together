import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { OpenSubtitlesSearchService } from './opensubtitles-search.service.js';
import { OpenSubtitlesDownloadService } from './opensubtitles-download.service.js';
import { SubtitleSearchController } from './subtitle-search.controller.js';

@Module({
  imports: [AuthModule],
  controllers: [SubtitleSearchController],
  providers: [OpenSubtitlesSearchService, OpenSubtitlesDownloadService],
  exports: [OpenSubtitlesDownloadService],
})
export class SubtitleSearchModule {}
