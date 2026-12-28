import { DirectMessageEventStream } from '../../app/realtime/direct-message-event-stream';
import type { ConnectionState } from 'livekit-client';
import { DirectCallController as SharedController } from '../../../../../packages/direct-calls/controller';
import { listOpenDirectCalls, startDirectCall, updateDirectCall } from './client';
import { DirectCallMediaSession } from './media-session';

export type { DirectCallSnapshot } from '../../../../../packages/direct-calls/controller';

export class DirectCallController extends SharedController<DirectCallMediaSession, ConnectionState> {
  constructor(userId: string) {
    super(userId, {
      list: listOpenDirectCalls, start: startDirectCall, update: updateDirectCall,
      connect: (id, events, signal) => DirectCallMediaSession.connect(id, events, signal),
      subscribe: ({ changed, connected, disconnected }) => {
        if (typeof EventSource === 'undefined' && typeof WebSocket === 'undefined') return () => undefined;
        const events = new DirectMessageEventStream();
        events.addEventListener('call-changed', changed);
        events.addEventListener('open', connected);
        events.addEventListener('error', disconnected);
        return () => events.close();
      },
    });
  }
}
