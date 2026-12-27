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
        if (typeof EventSource === 'undefined') return () => undefined;
        const events = new EventSource('/api/direct-messages/events');
        events.addEventListener('call-changed', changed);
        events.addEventListener('open', connected);
        events.addEventListener('error', disconnected);
        return () => events.close();
      },
    });
  }
}
