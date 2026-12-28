import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';
import { LocalMediaRenditionStorageService } from './media-rendition-storage.service.js';
import { MediaContentController } from './media-content.controller.js';
import { MediaDownloadUrlController } from './media-download-url.controller.js';
import { MediaDownloadUrlService } from './media-download-url.service.js';
import { MediaLibraryController } from './media-library.controller.js';
import { MediaLibraryService } from './media-library.service.js';
import { MediaAssetDeletionService } from './media-asset-deletion.service.js';
import { MediaDeletionScheduleController } from './media-deletion-schedule.controller.js';
import { MediaDeletionScheduleService } from './media-deletion-schedule.service.js';
import { MediaSubtitlesController } from './media-subtitles.controller.js';
import { MediaSubtitlesService } from './media-subtitles.service.js';
import { MediaSubtitleImportController } from './media-subtitle-import.controller.js';
import { SubtitleSearchModule } from '../subtitle-search/subtitle-search.module.js';
import { MediaStorageReconcilerService } from './media-storage-reconciler.service.js';
import { MediaUploadCompletionService } from './media-upload-completion.service.js';
import { MediaUploadCompletionWorkerService } from './media-upload-completion-worker.service.js';
import { MediaUploadLockService } from './media-upload-lock.service.js';
import { MediaUploadPartsService } from './media-upload-parts.service.js';
import { MediaUploadSessionsService } from './media-upload-sessions.service.js';
import { MediaProcessingController } from '../media-processing/media-processing.controller.js';
import { MediaProcessingDispatcherService } from '../media-processing/media-processing-dispatcher.service.js';
import { MediaProcessingQueueModule } from '../media-processing/media-processing-queue.module.js';
import { MediaProcessingService } from '../media-processing/media-processing.service.js';

@Module({
  imports: [AuthModule, MediaProcessingQueueModule, SubtitleSearchModule],
  controllers: [MediaLibraryController, MediaDeletionScheduleController, MediaContentController, MediaDownloadUrlController, MediaSubtitlesController, MediaSubtitleImportController, MediaProcessingController],
  providers: [
    LocalMediaStorageService,
    LocalMediaRenditionStorageService,
    MediaLibraryService,
    MediaDownloadUrlService,
    MediaAssetDeletionService,
    MediaDeletionScheduleService,
    MediaSubtitlesService,
    MediaStorageReconcilerService,
    MediaUploadCompletionService,
    MediaUploadCompletionWorkerService,
    MediaUploadLockService,
    MediaUploadPartsService,
    MediaUploadSessionsService,
    MediaProcessingDispatcherService,
    MediaProcessingService,
  ],
  exports: [LocalMediaStorageService, LocalMediaRenditionStorageService],
})
export class MediaLibraryModule {}
