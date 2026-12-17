import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { DirectMessageConversationAccessService } from '../social/direct-message-conversation-access.service.js';
import { MessageAttachmentReadService } from './message-attachment-read.service.js';
import { MessageAttachmentStorageService } from './message-attachment-storage.service.js';
import { MessageAttachmentUploadService } from './message-attachment-upload.service.js';
import { MessageAttachmentsController } from './message-attachments.controller.js';
import { MessageAttachmentReconcilerService } from './message-attachment-reconciler.service.js';

@Module({
  imports: [AuthModule],
  controllers: [MessageAttachmentsController],
  providers: [
    DirectMessageConversationAccessService,
    MessageAttachmentReadService,
    MessageAttachmentReconcilerService,
    MessageAttachmentStorageService,
    MessageAttachmentUploadService,
  ],
  exports: [MessageAttachmentStorageService],
})
export class MessageAttachmentsModule {}
