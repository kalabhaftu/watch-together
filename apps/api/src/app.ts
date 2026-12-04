import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { MEDIA_UPLOAD_PART_BYTES } from '../../../packages/contracts/media-library.js';
import { AppModule } from './app.module.js';

export async function createApp(): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({ bodyLimit: MEDIA_UPLOAD_PART_BYTES });
  adapter.getInstance().addContentTypeParser(
    'application/octet-stream',
    (request, payload, done) => done(null, payload),
  );
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    adapter,
  );
  app.enableShutdownHooks();
  return app;
}
