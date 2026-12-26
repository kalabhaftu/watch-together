import { Module } from '@nestjs/common';
import { MediaProcessingQueueService } from './media-processing-queue.service.js';

@Module({
  providers: [MediaProcessingQueueService],
  exports: [MediaProcessingQueueService],
})
export class MediaProcessingQueueModule {}
