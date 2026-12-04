import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { LocalMediaStorageService } from './local-media-storage.service.js';
import { MediaContentController } from './media-content.controller.js';
import { MediaLibraryController } from './media-library.controller.js';
import { MediaLibraryService } from './media-library.service.js';
import { MediaStorageReconcilerService } from './media-storage-reconciler.service.js';
import { MediaUploadCompletionService } from './media-upload-completion.service.js';
import { MediaUploadLockService } from './media-upload-lock.service.js';
import { MediaUploadPartsService } from './media-upload-parts.service.js';
import { MediaUploadSessionsService } from './media-upload-sessions.service.js';

@Module({
  imports: [AuthModule],
  controllers: [MediaLibraryController, MediaContentController],
  providers: [
    LocalMediaStorageService,
    MediaLibraryService,
    MediaStorageReconcilerService,
    MediaUploadCompletionService,
    MediaUploadLockService,
    MediaUploadPartsService,
    MediaUploadSessionsService,
  ],
  exports: [LocalMediaStorageService],
})
export class MediaLibraryModule {}
