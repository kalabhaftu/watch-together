import { readRoomRealtimeEvent, roomRealtimeEvents } from '../../../../../packages/contracts/room-realtime';
import { SocketBackedEventStream } from './socket-backed-event-stream';

export class RoomEventStream extends SocketBackedEventStream {
  constructor(roomId: string) {
    super({
      fallbackUrl: `/api/rooms/${encodeURIComponent(roomId)}/playback/events`,
      eventNames: [...roomRealtimeEvents, 'access-revoked'],
      configure(socket, controls) {
        socket.on('room:event', (value: unknown) => {
          const event = readRoomRealtimeEvent(value, roomId);
          if (event) controls.receive(event.event, event.data);
        });
        socket.on('room:closed', (value: unknown) => {
          if (!value || typeof value !== 'object' || !('roomId' in value) || value.roomId !== roomId ||
              !('reason' in value)) return;
          if (value.reason === 'revoked') controls.revoked();
          else controls.unavailable();
        });
        socket.on('connect', () => {
          socket.emit('room:subscribe', { roomId }, (result: { ok?: boolean }) => {
            if (result?.ok) controls.ready();
            else controls.unavailable();
          });
        });
      },
    });
  }
}
