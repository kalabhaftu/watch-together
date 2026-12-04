import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { ProfilePhotoStorageReconcilerService } from './profile-photo-storage-reconciler.service.js';
import { ProfilePhotoStorageService } from './profile-photo-storage.service.js';
import { ProfilePhotosController } from './profile-photos.controller.js';
import { ProfilePhotosService } from './profile-photos.service.js';

@Module({
  imports: [AuthModule],
  controllers: [ProfilePhotosController],
  providers: [ProfilePhotoStorageService, ProfilePhotosService, ProfilePhotoStorageReconcilerService],
})
export class ProfilePhotosModule {}
