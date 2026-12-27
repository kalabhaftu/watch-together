import type { ConnectionState } from 'livekit-client';
import { DirectCallController } from '../../../packages/direct-calls/controller';
import { listOpenDirectCalls, startDirectCall, updateDirectCall } from './desktop-direct-calls-client';
import { DirectCallMediaSession } from './desktop-direct-call-media-session';

export class DesktopDirectCallController extends DirectCallController<DirectCallMediaSession, ConnectionState> {
  constructor(userId: string) {
    super(userId, {
      list: listOpenDirectCalls, start: startDirectCall, update: updateDirectCall,
      connect: (id, events, signal) => DirectCallMediaSession.connect(id, events, signal),
    });
  }
}
