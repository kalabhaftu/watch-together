'use client';

import { Room, RoomEvent, type ConnectionState } from 'livekit-client';
import { directCallMediaToken } from './client';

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
    private readonly videoAllowed: boolean,
    private readonly events: MediaEvents,
    private readonly signal?: AbortSignal,
  ) {
    room.on(RoomEvent.ParticipantConnected, this.changed);
    room.on(RoomEvent.ParticipantDisconnected, this.changed);
    room.on(RoomEvent.TrackPublished, this.changed);
    room.on(RoomEvent.TrackUnpublished, this.changed);
    room.on(RoomEvent.TrackSubscribed, this.changed);
    room.on(RoomEvent.TrackUnsubscribed, this.changed);
    room.on(RoomEvent.TrackMuted, this.changed);
    room.on(RoomEvent.TrackUnmuted, this.changed);
    room.on(RoomEvent.LocalTrackPublished, this.changed);
    room.on(RoomEvent.LocalTrackUnpublished, this.changed);
    room.on(RoomEvent.ConnectionStateChanged, this.stateChanged);
    room.on(RoomEvent.Disconnected, this.disconnected);
    signal?.addEventListener('abort', this.aborted, { once: true });
  }

  static async connect(callId: string, events: MediaEvents = {}, signal?: AbortSignal): Promise<DirectCallMediaSession> {
    const grant = await directCallMediaToken(callId, signal);
    signal?.throwIfAborted();
    const room = new Room({ adaptiveStream: true, dynacast: true });
    const session = new DirectCallMediaSession(room, grant.call.kind === 'video', events, signal);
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
    this.room.off(RoomEvent.ParticipantConnected, this.changed);
    this.room.off(RoomEvent.ParticipantDisconnected, this.changed);
    this.room.off(RoomEvent.TrackPublished, this.changed);
    this.room.off(RoomEvent.TrackUnpublished, this.changed);
    this.room.off(RoomEvent.TrackSubscribed, this.changed);
    this.room.off(RoomEvent.TrackUnsubscribed, this.changed);
    this.room.off(RoomEvent.TrackMuted, this.changed);
    this.room.off(RoomEvent.TrackUnmuted, this.changed);
    this.room.off(RoomEvent.LocalTrackPublished, this.changed);
    this.room.off(RoomEvent.LocalTrackUnpublished, this.changed);
    this.room.off(RoomEvent.ConnectionStateChanged, this.stateChanged);
    this.room.off(RoomEvent.Disconnected, this.disconnected);
  }
}
