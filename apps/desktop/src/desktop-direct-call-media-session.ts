import type { Room, RoomEvent, Track, ConnectionState } from 'livekit-client';
import { directCallMediaToken } from './desktop-direct-calls-client';

type MediaEvents = {
  onChange?: (room: Room) => void;
  onConnectionState?: (state: ConnectionState) => void;
  onDisconnected?: () => void;
};

/**
 * Owns one direct-call LiveKit connection. Capture starts only after an explicit
 * device command. The caller renders remote tracks from the room's participants.
 */
export class DirectCallMediaSession {
  private closed = false;
  private connecting = true;
  private commands: Promise<unknown> = Promise.resolve();
  private closing: Promise<void> | undefined;
  private readonly changed = () => { if (!this.closed) this.events.onChange?.(this.room); };
  private readonly stateChanged = (state: ConnectionState) => {
    if (!this.closed) this.events.onConnectionState?.(state);
  };
  private readonly disconnected = () => {
    if (!this.closed) {
      this.closed = true;
      this.unbind();
      this.events.onDisconnected?.();
    }
  };
  private readonly aborted = () => { void this.close(); };

  private constructor(
    readonly room: Room,
    private readonly roomEvents: typeof RoomEvent,
    readonly sources: typeof Track.Source,
    private readonly videoAllowed: boolean,
    private readonly events: MediaEvents,
    private readonly signal?: AbortSignal,
  ) {
    room.on(this.roomEvents.ParticipantConnected, this.changed);
    room.on(this.roomEvents.ParticipantDisconnected, this.changed);
    room.on(this.roomEvents.TrackPublished, this.changed);
    room.on(this.roomEvents.TrackUnpublished, this.changed);
    room.on(this.roomEvents.TrackSubscribed, this.changed);
    room.on(this.roomEvents.TrackUnsubscribed, this.changed);
    room.on(this.roomEvents.TrackMuted, this.changed);
    room.on(this.roomEvents.TrackUnmuted, this.changed);
    room.on(this.roomEvents.LocalTrackPublished, this.changed);
    room.on(this.roomEvents.LocalTrackUnpublished, this.changed);
    room.on(this.roomEvents.ConnectionStateChanged, this.stateChanged);
    room.on(this.roomEvents.Disconnected, this.disconnected);
    signal?.addEventListener('abort', this.aborted, { once: true });
  }

  static async connect(callId: string, events: MediaEvents = {}, signal?: AbortSignal): Promise<DirectCallMediaSession> {
    const grant = await directCallMediaToken(callId, signal);
    signal?.throwIfAborted();
    const { Room, RoomEvent, Track } = await import('livekit-client');
    signal?.throwIfAborted();
    const room = new Room({ adaptiveStream: true, dynacast: true });
    const session = new DirectCallMediaSession(room, RoomEvent, Track.Source, grant.call.kind === 'video', events, signal);
    try {
      await room.connect(grant.serverUrl, grant.token);
      session.connecting = false;
      if (session.closed || signal?.aborted) {
        await session.close();
        throw new DOMException('Call connection cancelled.', 'AbortError');
      }
      session.changed();
      return session;
    } catch (error) {
      session.connecting = false;
      await session.close();
      throw error;
    }
  }

  setMicrophoneEnabled(enabled: boolean) {
    return this.deviceCommand(() => this.room.localParticipant.setMicrophoneEnabled(enabled));
  }

  setCameraEnabled(enabled: boolean) {
    if (enabled && !this.videoAllowed) return Promise.reject(new Error('This call does not allow video.'));
    return this.deviceCommand(() => this.room.localParticipant.setCameraEnabled(enabled));
  }

  /** Call from a user gesture when browser autoplay blocks remote audio. */
  startAudio() {
    if (this.closed) return Promise.reject(new Error('Call connection is closed.'));
    return this.room.startAudio();
  }

  close(): Promise<void> {
    if (this.closing) return this.closing;
    this.closed = true;
    this.unbind();
    // Let an in-flight connect settle before disconnecting the SDK.
    if (this.connecting) return Promise.resolve();
    this.closing = this.room.disconnect(true);
    return this.closing;
  }

  private deviceCommand<T>(command: () => Promise<T>): Promise<T> {
    const operation = this.commands.then(async () => {
      if (this.closed) throw new Error('Call connection is closed.');
      try {
        return await command();
      } finally {
        if (this.closed) await this.room.disconnect(true);
        else this.changed();
      }
    });
    this.commands = operation.catch(() => undefined);
    return operation;
  }

  private unbind() {
    this.signal?.removeEventListener('abort', this.aborted);
    this.room.off(this.roomEvents.ParticipantConnected, this.changed);
    this.room.off(this.roomEvents.ParticipantDisconnected, this.changed);
    this.room.off(this.roomEvents.TrackPublished, this.changed);
    this.room.off(this.roomEvents.TrackUnpublished, this.changed);
    this.room.off(this.roomEvents.TrackSubscribed, this.changed);
    this.room.off(this.roomEvents.TrackUnsubscribed, this.changed);
    this.room.off(this.roomEvents.TrackMuted, this.changed);
    this.room.off(this.roomEvents.TrackUnmuted, this.changed);
    this.room.off(this.roomEvents.LocalTrackPublished, this.changed);
    this.room.off(this.roomEvents.LocalTrackUnpublished, this.changed);
    this.room.off(this.roomEvents.ConnectionStateChanged, this.stateChanged);
    this.room.off(this.roomEvents.Disconnected, this.disconnected);
  }
}
