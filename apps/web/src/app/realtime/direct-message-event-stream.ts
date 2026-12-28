import { readDirectRealtimeEvent } from '../../../../../packages/contracts/direct-realtime';
import { SocketBackedEventStream } from './socket-backed-event-stream';

const EVENTS = ['typing', 'call-changed', 'messages-changed', 'read-position-changed', 'message-change', 'access-revoked'] as const;

export class DirectMessageEventStream extends SocketBackedEventStream {
  constructor(conversationId?: string) {
    super({
      fallbackUrl: conversationId
        ? `/api/direct-messages/conversations/${encodeURIComponent(conversationId)}/events`
        : '/api/direct-messages/events',
      eventNames: EVENTS,
      configure(socket, controls) {
        socket.on('direct:event', (value: unknown) => {
          const event = readDirectRealtimeEvent(value);
          if (!event || (conversationId && event.conversationId !== conversationId.toLowerCase())) return;
          if (!conversationId && !['call-changed', 'messages-changed', 'read-position-changed'].includes(event.event)) return;
          controls.receive(event.event, event.data);
        });
        socket.on('direct:closed', (value: unknown) => {
          if (!value || typeof value !== 'object' || !('reason' in value)) return;
          const closedId = 'conversationId' in value ? value.conversationId : undefined;
          if (closedId !== conversationId) return;
          if (value.reason === 'revoked') controls.revoked();
          else controls.unavailable();
        });
        socket.on('connect', () => {
          socket.emit('direct:subscribe', conversationId ? { conversationId } : {}, (result: { ok?: boolean }) => {
            if (result?.ok) controls.ready();
            else controls.unavailable();
          });
        });
      },
    });
  }
}
