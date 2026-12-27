import type { DirectCall, DirectCallKind, DirectCallList } from '../contracts/direct-calls';

export class DirectCallRequestError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

type CallMedia = {
  setMicrophoneEnabled(enabled: boolean): Promise<unknown>;
  setCameraEnabled(enabled: boolean): Promise<unknown>;
  startAudio(): Promise<unknown>;
  close(): Promise<void>;
};

type CallDependencies<Media, State> = {
  list(signal?: AbortSignal): Promise<DirectCallList>;
  start(conversationId: string, requestId: string, kind: DirectCallKind, signal?: AbortSignal): Promise<DirectCall>;
  update(callId: string, action: 'accept' | 'decline' | 'end', signal?: AbortSignal): Promise<DirectCall>;
  connect(callId: string, events: {
    onChange(): void;
    onConnectionState(state: State): void;
    onDisconnected(): void;
  }, signal: AbortSignal): Promise<Media>;
  subscribe?(events: { changed(): void; connected(): void; disconnected(): void }): () => void;
};

export type DirectCallSnapshot<Media, State> = {
  call: DirectCall | null;
  incoming: boolean;
  media: Media | null;
  connectionState: State | null;
  mediaRevision: number;
  busy: boolean;
  connecting: boolean;
  error: string | null;
};

const emptySnapshot = <Media, State>(): DirectCallSnapshot<Media, State> => ({
  call: null, incoming: false, media: null, connectionState: null,
  mediaRevision: 0, busy: false, connecting: false, error: null,
});

/** Coordinates call signaling and media without owning any presentation. */
export class DirectCallController<Media extends CallMedia, State extends string> {
  private snapshot = emptySnapshot<Media, State>();
  private listeners = new Set<() => void>();
  private lifetime: AbortController | null = null;
  private connection: AbortController | null = null;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private stopEvents: (() => void) | null = null;
  private eventsConnected = false;
  private wakePending = false;
  private epoch = 0;
  private refreshing = false;
  private autoJoinId: string | null = null;

  constructor(readonly userId: string, private readonly dependencies: CallDependencies<Media, State>) {}

  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  startPolling() {
    if (this.lifetime) return;
    this.lifetime = new AbortController();
    this.stopEvents = this.dependencies.subscribe?.({
      changed: this.wake, connected: this.onEventsOpen, disconnected: this.onEventsError,
    }) ?? null;
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    void this.poll(this.lifetime);
  }

  dispose() {
    this.epoch += 1;
    this.lifetime?.abort();
    this.lifetime = null;
    this.stopEvents?.();
    this.stopEvents = null;
    this.eventsConnected = false;
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    this.wakePending = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    this.autoJoinId = null;
    this.releaseMedia();
    this.publish(emptySnapshot<Media, State>());
  }

  async start(conversationId: string, kind: DirectCallKind) {
    await this.action(async (signal) => {
      const call = await this.dependencies.start(conversationId, crypto.randomUUID(), kind, signal);
      if (signal.aborted) return;
      this.autoJoinId = call.id;
      this.applyCall(call);
    });
  }

  async accept() {
    const call = this.snapshot.call;
    if (!call || !this.snapshot.incoming) return;
    await this.action(async (signal) => {
      const accepted = await this.dependencies.update(call.id, 'accept', signal);
      if (signal.aborted) return;
      this.autoJoinId = accepted.status === 'active' ? accepted.id : null;
      this.applyCall(accepted);
    });
  }

  async decline() { await this.finish('decline'); }
  async end() { await this.finish('end'); }

  /** Join an already-active call, including one accepted on another device. */
  join() {
    const call = this.snapshot.call;
    if (!call || call.status !== 'active' || this.snapshot.media || this.snapshot.connecting) return;
    this.autoJoinId = call.id;
    void this.connect(call, false);
  }

  async setMicrophoneEnabled(enabled: boolean) {
    await this.deviceCommand((media) => media.setMicrophoneEnabled(enabled));
  }

  async setCameraEnabled(enabled: boolean) {
    await this.deviceCommand((media) => media.setCameraEnabled(enabled));
  }

  async startAudio() {
    await this.deviceCommand((media) => media.startAudio());
  }

  clearError() { this.publish({ error: null }); }

  private async finish(action: 'decline' | 'end') {
    const call = this.snapshot.call;
    if (!call) return;
    await this.action(async (signal) => {
      const result = await this.dependencies.update(call.id, action, signal);
      if (signal.aborted) return;
      this.autoJoinId = null;
      this.applyCall(result);
    });
  }

  private async action(operation: (signal: AbortSignal) => Promise<void>) {
    const lifetime = this.lifetime;
    if (!lifetime || this.snapshot.busy) return;
    this.epoch += 1;
    this.publish({ busy: true, error: null });
    try {
      await operation(lifetime.signal);
    } catch (error) {
      if (!lifetime.signal.aborted) this.publish({ error: callError(error) });
    } finally {
      if (this.lifetime === lifetime) {
        this.publish({ busy: false });
        if (this.wakePending) this.wake();
      }
    }
  }

  private onVisibilityChange = () => {
    if (document.visibilityState === 'visible') this.wake();
  };

  private onEventsOpen = () => {
    this.eventsConnected = true;
    this.wake();
  };

  private onEventsError = () => {
    if (!this.eventsConnected) return;
    this.eventsConnected = false;
    this.wake();
  };

  private wake = () => {
    const lifetime = this.lifetime;
    if (!lifetime) return;
    if (this.refreshing || this.snapshot.busy) {
      this.wakePending = true;
      return;
    }
    this.wakePending = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = undefined;
    void this.poll(lifetime);
  };

  private async poll(lifetime: AbortController) {
    if (this.lifetime !== lifetime) return;
    if (!this.refreshing && !this.snapshot.busy) {
      this.refreshing = true;
      const epoch = this.epoch;
      try {
        const { calls } = await this.dependencies.list(lifetime.signal);
        if (this.lifetime === lifetime && epoch === this.epoch) {
          const call = calls.find((item) => item.callerId === this.userId || item.calleeId === this.userId) ?? null;
          this.applyCall(call);
        }
      } catch (error) {
        if (this.lifetime === lifetime && epoch === this.epoch && !lifetime.signal.aborted) {
          if (error instanceof DirectCallRequestError && (error.status === 401 || error.status === 404)) {
            this.autoJoinId = null;
            this.releaseMedia();
            this.publish({ ...emptySnapshot<Media, State>(), error: callError(error) });
          }
        }
      } finally {
        this.refreshing = false;
      }
    }
    if (this.lifetime === lifetime) {
      const delay = this.wakePending && !this.snapshot.busy ? 0 : this.eventsConnected ? 15_000 : 5_000;
      this.wakePending = false;
      this.timer = setTimeout(() => { void this.poll(lifetime); }, delay);
    }
  }

  private applyCall(call: DirectCall | null) {
    const open = call && (call.status === 'ringing' || call.status === 'active') ? call : null;
    const previous = this.snapshot.call;
    if (!open || previous?.id !== open.id || open.status !== 'active') this.releaseMedia();
    if (!open) this.autoJoinId = null;
    this.publish({ call: open, incoming: !!open && open.status === 'ringing' && open.calleeId === this.userId });
    if (open?.status === 'active' && this.autoJoinId === open.id && !this.snapshot.media && !this.snapshot.connecting) {
      void this.connect(open, true);
    }
  }

  private async connect(call: DirectCall, enableCamera: boolean) {
    if (!this.lifetime || this.connection) return;
    const connection = new AbortController();
    this.connection = connection;
    this.publish({ connecting: true, error: null });
    try {
      const media = await this.dependencies.connect(call.id, {
        onChange: () => {
          if (this.connection === connection) this.publish({ mediaRevision: this.snapshot.mediaRevision + 1 });
        },
        onConnectionState: (connectionState) => {
          if (this.connection === connection) this.publish({ connectionState });
        },
        onDisconnected: () => {
          if (this.connection !== connection) return;
          this.connection = null;
          this.autoJoinId = null;
          this.publish({ media: null, connecting: false, connectionState: null, error: 'Call media disconnected. Join again to reconnect.' });
        },
      }, connection.signal);
      if (this.connection !== connection || connection.signal.aborted) {
        await media.close();
        return;
      }
      this.publish({ media, connecting: false });
      // Rejoining starts audio only. Camera capture requires a video-call action.
      await media.setMicrophoneEnabled(true);
      if (enableCamera && call.kind === 'video' && this.snapshot.media === media) await media.setCameraEnabled(true);
    } catch (error) {
      if (this.connection === connection && !connection.signal.aborted) {
        this.autoJoinId = null;
        this.publish({ connecting: false, error: callError(error) });
        if (!this.snapshot.media) this.releaseMedia();
      }
    }
  }

  private async deviceCommand(operation: (media: Media) => Promise<unknown>) {
    const media = this.snapshot.media;
    if (!media) return;
    try {
      await operation(media);
      if (this.snapshot.media === media) this.publish({ error: null, mediaRevision: this.snapshot.mediaRevision + 1 });
    } catch (error) {
      if (this.snapshot.media === media) this.publish({ error: callError(error) });
    }
  }

  private releaseMedia() {
    const connection = this.connection;
    this.connection = null;
    connection?.abort();
    if (this.snapshot.media) void this.snapshot.media.close().catch(() => undefined);
    if (this.snapshot.media || this.snapshot.connecting || this.snapshot.connectionState) {
      this.publish({ media: null, connecting: false, connectionState: null });
    }
  }

  private publish(changes: Partial<DirectCallSnapshot<Media, State>>) {
    this.snapshot = { ...this.snapshot, ...changes };
    for (const listener of this.listeners) listener();
  }
}

function callError(error: unknown): string {
  if (error instanceof DirectCallRequestError) return error.message;
  if (error instanceof Error && error.name === 'NotAllowedError') {
    return 'Microphone or camera permission was denied. Check your browser permissions and try again.';
  }
  return 'Call media could not be started. Check your devices and connection, then try again.';
}
