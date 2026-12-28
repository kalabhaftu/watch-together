import type { IncomingMessage } from 'node:http';
import { randomUUID } from 'node:crypto';
import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, type NestFastifyApplication } from '@nestjs/platform-fastify';
import { MEDIA_UPLOAD_PART_BYTES } from '../../../packages/contracts/media-library.js';
import { AppModule } from './app.module.js';
import { rewriteVersionedApiUrl } from './api-version-url.js';
import { HttpMetricsService } from './observability/http-metrics.service.js';
import { AuthService } from './auth/auth.service.js';
import { AuthRateLimiter } from './auth/rate-limiter.js';
import { PlaybackService } from './rooms/playback.service.js';
import { RoomEventHub } from './rooms/room-event-hub.js';
import { DirectMessageEventsHub } from './social/direct-message-events-hub.js';
import { DirectMessageConversationAccessService } from './social/direct-message-conversation-access.service.js';
import { attachRealtimeSocketServer } from './realtime/realtime-socket-server.js';
import { registerPublicResponseCompression } from './http/public-response-compression.js';

export async function createApp(): Promise<NestFastifyApplication> {
  const adapter = new FastifyAdapter({
    bodyLimit: MEDIA_UPLOAD_PART_BYTES,
    requestIdHeader: false,
    genReqId: () => randomUUID(),
    rewriteUrl: (request: IncomingMessage) => rewriteVersionedApiUrl(request.url ?? '/'),
  });
  registerPublicResponseCompression(adapter);
  adapter.getInstance().addContentTypeParser(
    'application/octet-stream',
    (request, payload, done) => done(null, payload),
  );
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    adapter,
  );
  const metrics = app.get(HttpMetricsService);
  const closeRealtimeSockets = attachRealtimeSocketServer(adapter.getInstance().server, {
    auth: app.get(AuthService), limiter: app.get(AuthRateLimiter),
    playback: app.get(PlaybackService), hub: app.get(RoomEventHub),
    directHub: app.get(DirectMessageEventsHub), directAccess: app.get(DirectMessageConversationAccessService),
  });
  adapter.getInstance().addHook('preClose', async () => { closeRealtimeSockets(); });
  adapter.getInstance().addHook('onRequest', (request, reply, done) => {
    reply.header('X-Request-Id', request.id);
    metrics.begin(request);
    done();
  });
  adapter.getInstance().addHook('onResponse', (request, reply, done) => {
    metrics.finish(request, request.method, request.routeOptions.url, reply.statusCode);
    done();
  });
  app.enableShutdownHooks();
  return app;
}
