import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';
import { LocalMediaRenditionStorageService } from './media-rendition-storage.service.js';
import { MediaContentController } from './media-content.controller.js';
import { MediaLibraryController } from './media-library.controller.js';
import { MediaLibraryService } from './media-library.service.js';
import { MediaSubtitlesController } from './media-subtitles.controller.js';
import { MediaSubtitlesService } from './media-subtitles.service.js';
import { MediaStorageReconcilerService } from './media-storage-reconciler.service.js';
import { MediaUploadCompletionService } from './media-upload-completion.service.js';
import { MediaUploadCompletionWorkerService } from './media-upload-completion-worker.service.js';
import { MediaUploadLockService } from './media-upload-lock.service.js';
import { MediaUploadPartsService } from './media-upload-parts.service.js';
import { MediaUploadSessionsService } from './media-upload-sessions.service.js';
import { MediaProcessingController } from '../media-processing/media-processing.controller.js';
import { MediaProcessingDispatcherService } from '../media-processing/media-processing-dispatcher.service.js';
import { MediaProcessingQueueService } from '../media-processing/media-processing-queue.service.js';
import { MediaProcessingService } from '../media-processing/media-processing.service.js';

@Module({
  imports: [AuthModule],
  controllers: [MediaLibraryController, MediaContentController, MediaSubtitlesController, MediaProcessingController],
  providers: [
    LocalMediaStorageService,
    LocalMediaRenditionStorageService,
    MediaLibraryService,
    MediaSubtitlesService,
    MediaStorageReconcilerService,
    MediaUploadCompletionService,
    MediaUploadCompletionWorkerService,
    MediaUploadLockService,
    MediaUploadPartsService,
    MediaUploadSessionsService,
    MediaProcessingDispatcherService,
    MediaProcessingQueueService,
    MediaProcessingService,
  ],
  exports: [LocalMediaStorageService, LocalMediaRenditionStorageService],
})
export class MediaLibraryModule {}
