import {
  readSharedBrowserJoinResponse,
  type SharedBrowserJoinResponse,
} from '../../../../../../packages/contracts/shared-browser';

export type SharedBrowserNekoStatus = 'disconnected' | 'connecting' | 'connected';
export type SharedBrowserMediaStatus = 'waiting' | 'playing' | 'stalled' | 'failed';

export type SharedBrowserNekoInput = {
  isReady(): boolean;
  move(x: number, y: number): void;
  button(button: 1 | 2 | 3, down: boolean): void;
  scroll(deltaX: number, deltaY: number, controlKey?: boolean): void;
  key(keysym: number, down: boolean): boolean;
};

export type SharedBrowserNekoHandle = {
  input: SharedBrowserNekoInput | null;
  mapPointer(clientX: number, clientY: number): { x: number; y: number } | null;
  subscribe(listener: (status: SharedBrowserNekoStatus) => void): () => void;
  subscribeMedia(listener: (status: SharedBrowserMediaStatus) => void): () => void;
  retryPlayback(): Promise<boolean>;
  subscribeAudioMuted(listener: (muted: boolean) => void): () => void;
  setAudioMuted(muted: boolean): Promise<void>;
  dispose(): void;
};

export type MountSharedBrowserNekoOptions = {
  container: HTMLElement;
  join: unknown;
  isAuthorizedController?: () => boolean;
  signal?: AbortSignal;
};

const AUTHENTICATION_TIMEOUT_MS = 10_000;
const CONNECTION_READINESS_TIMEOUT_MS = 30_000;
const VIDEO_READINESS_TIMEOUT_MS = 12_000;

function authenticateNekoClient(
  authenticate: (signal: AbortSignal) => Promise<void>,
  outerSignal: AbortSignal | undefined,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const controller = new AbortController();
    const finish = (error: unknown, failed: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timeout);
      outerSignal?.removeEventListener('abort', abort);
      if (failed) reject(error);
      else resolve();
    };
    const abort = () => {
      controller.abort();
      finish(new DOMException('Mount aborted.', 'AbortError'), true);
    };
    const timeout = window.setTimeout(
      () => {
        controller.abort();
        finish(new DOMException('Shared browser authentication timed out.', 'TimeoutError'), true);
      },
      AUTHENTICATION_TIMEOUT_MS,
    );

    if (outerSignal?.aborted) {
      abort();
      return;
    }
    outerSignal?.addEventListener('abort', abort, { once: true });
    void authenticate(controller.signal).then(() => finish(undefined, false), (error) => finish(error, true));
  });
}

function getSameOriginGatewayUrl(join: SharedBrowserJoinResponse): string {
  const url = new URL(join.gatewayPath, window.location.origin);
  if (url.origin !== window.location.origin || url.search || url.hash || url.username || url.password) {
    throw new Error('The shared browser gateway path is not a safe same-origin path.');
  }
  return url.href;
}

function isValidInputNumber(value: number): boolean {
  return Number.isFinite(value);
}

/**
 * Mounts a Neko viewer through the same-origin, cookie-authenticated Watch gateway.
 * The package's `mount()` helper is intentionally not used because it attaches an
 * Overlay with paste and file-drop handlers. Controller input is exposed as guarded
 * methods so the room UI can deliver mouse and keyboard events without clipboard or
 * file transfer surfaces.
 */
export async function mountSharedBrowserNeko(
  options: MountSharedBrowserNekoOptions,
): Promise<SharedBrowserNekoHandle> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    throw new Error('The shared browser can only be mounted in a browser.');
  }

  const join = readSharedBrowserJoinResponse(options.join);
  if (!join || Date.parse(join.expiresAt) <= Date.now()) {
    throw new Error('The shared browser connection is invalid or expired.');
  }
  if (options.signal?.aborted) throw new DOMException('Mount aborted.', 'AbortError');

  const gatewayUrl = getSameOriginGatewayUrl(join);
  const { NekoClient, WebRTCTransport } = await import('@m1k1o/neko');
  if (options.signal?.aborted) throw new DOMException('Mount aborted.', 'AbortError');
  if (!WebRTCTransport.supported()) {
    throw new Error('This browser does not support WebRTC video. Open the room in a WebRTC-enabled browser.');
  }

  const transport = new WebRTCTransport({ iceTransportPolicy: 'relay' });
  // The SDK silently drops input until its separate data channel opens.
  let inputChannel: RTCDataChannel | null = null;
  const bindInput = transport.input.bind.bind(transport.input);
  transport.input.bind = (channel) => {
    inputChannel = channel;
    bindInput(channel);
  };
  const client = new NekoClient({
    autologin: false,
    autoconnect: false,
    autoplay: true,
    clipboard: false,
    transport,
  });
  // Neko also reports its socket as connected when the media transport is
  // unavailable. Do not enable control without an established WebRTC peer.
  let transportStatus: 'disconnected' | 'connecting' | 'connected' | 'unavailable' = 'disconnected';
  let transportFailed = false;
  const stopTransportStatus = client.transport.on('state', (state) => {
    transportStatus = state.status;
  });
  const stopTransportError = client.transport.on('error', () => {
    // Never expose SDK errors, SDP, candidate addresses, or credentials to the UI.
    transportFailed = true;
  });
  const frame = document.createElement('div');
  frame.style.cssText = 'position:relative;width:100%;height:100%;min-height:18rem;overflow:hidden;background:#09090b';
  options.container.append(frame);

  let detachStream: (() => void) | undefined;
  let stopControlSync: (() => void) | undefined;
  let mediaElement: HTMLVideoElement | null = null;
  let startingPlayback = false;
  // The SDK waits for canplaythrough before autoplaying. Live streams may never emit it.
  const startPlayback = () => {
    if (disposed || startingPlayback || !mediaElement?.srcObject || !mediaElement.paused) return;
    startingPlayback = true;
    void client.play().catch(() => {
      // The SDK retries muted when autoplay is blocked; a later media event can retry other failures.
    }).finally(() => { startingPlayback = false; });
  };
  let disposed = false;
  const pressedKeys = new Set<number>();
  const releaseKeys = () => {
    for (const keysym of [...pressedKeys].reverse()) {
      try {
        if (client.connected && transportStatus === 'connected' && client.controlling) client.input.key(keysym, false);
      } catch {
        // A disconnected transport cannot deliver key releases.
      }
    }
    pressedKeys.clear();
  };
  const cleanUp = () => {
    if (disposed) return;
    releaseKeys();
    disposed = true;
    options.signal?.removeEventListener('abort', cleanUp);
    stopControlSync?.();
    mediaElement?.removeEventListener('loadedmetadata', startPlayback);
    mediaElement?.removeEventListener('loadeddata', startPlayback);
    stopTransportStatus();
    stopTransportError();
    client.disconnect();
    detachStream?.();
    frame.remove();
  };
  options.signal?.addEventListener('abort', cleanUp, { once: true });

  try {
    client.setUrl(gatewayUrl);
    detachStream = client.transport.attach(frame);
    mediaElement = frame.querySelector('video');
    if (mediaElement) {
      mediaElement.style.objectFit = 'contain';
      mediaElement.addEventListener('loadedmetadata', startPlayback);
      mediaElement.addEventListener('loadeddata', startPlayback);
    }
    await authenticateNekoClient((signal) => client.authenticate(undefined, { signal }), options.signal);
    if (disposed) throw new DOMException('Mount aborted.', 'AbortError');
    client.connect();
    stopControlSync = synchronizeNekoControl();
  } catch (error) {
    cleanUp();
    throw error;
  }

  const input: SharedBrowserNekoInput | null = options.isAuthorizedController
    ? {
        isReady: canSendInput,
        move(x, y) {
          if (!canSendInput() || !isValidInputNumber(x) || !isValidInputNumber(y)) return;
          const screen = client.state.screen.size;
          client.input.move(
            Math.max(0, Math.min(Math.round(x), screen.width)),
            Math.max(0, Math.min(Math.round(y), screen.height)),
          );
        },
        button(button, down) {
          if (!canSendInput()) return;
          client.input.button(button, down);
        },
        scroll(deltaX, deltaY, controlKey = false) {
          if (!canSendInput() || !isValidInputNumber(deltaX) || !isValidInputNumber(deltaY)) return;
          client.input.scroll(deltaX, deltaY, controlKey);
        },
        key(keysym, down) {
          if (!Number.isSafeInteger(keysym) || keysym <= 0 || keysym > 0xffffffff) return false;
          if (down) {
            if (!canSendInput() || pressedKeys.has(keysym)) return false;
            pressedKeys.add(keysym);
            try {
              client.input.key(keysym, true);
              return true;
            } catch {
              releaseKeys();
              return false;
            }
          }
          if (!pressedKeys.has(keysym)) return false;
          pressedKeys.delete(keysym);
          try {
            if (!disposed && client.connected && transportStatus === 'connected' && client.controlling) {
              client.input.key(keysym, false);
              return true;
            }
          } catch {
            // The connection may have closed while releasing the key.
          }
          return false;
        },
      }
    : null;

  function canSendInput(): boolean {
    return !disposed &&
      options.isAuthorizedController?.() === true &&
      client.connected &&
      transportStatus === 'connected' &&
      inputChannel?.readyState === 'open' &&
      client.controlling &&
      client.session?.profile.can_host === true &&
      !client.state.control.locked;
  }

  function synchronizeNekoControl(): () => void {
    if (!options.isAuthorizedController) return () => undefined;
    let requested = false;
    let releasing = false;
    const synchronize = () => {
      if (disposed) return;
      const authorized = options.isAuthorizedController?.() === true;
      const canHost = client.session?.profile.can_host;
      if (!client.controlling) releasing = false;
      if ((!authorized || canHost === false || transportStatus !== 'connected') && client.controlling && !releasing) {
        releasing = true;
        releaseKeys();
        client.release();
      }

      const eligible = authorized && canHost === true && client.connected &&
        transportStatus === 'connected' && !client.state.control.locked;
      // Wait for any previous host to clear before requesting control. A single
      // request per eligible period avoids repeatedly sending denied requests.
      if (!eligible || client.state.control.host_id !== null) {
        requested = false;
      } else if (!requested) {
        requested = true;
        client.request();
      }
    };
    const unsubscribe = client.store.subscribe(synchronize);
    // The authorization callback can change independently of the SDK store.
    const timer = window.setInterval(synchronize, 500);
    synchronize();
    return () => {
      window.clearInterval(timer);
      unsubscribe();
      releaseKeys();
      if (client.controlling && !releasing) client.release();
    };
  }

  return {
    input,
    mapPointer(clientX, clientY) {
      if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return null;
      const bounds = frame.getBoundingClientRect();
      const screen = client.state.screen.size;
      if (bounds.width <= 0 || bounds.height <= 0 || screen.width <= 0 || screen.height <= 0) return null;
      const scale = Math.min(bounds.width / screen.width, bounds.height / screen.height);
      const contentWidth = screen.width * scale;
      const contentHeight = screen.height * scale;
      const left = bounds.left + (bounds.width - contentWidth) / 2;
      const top = bounds.top + (bounds.height - contentHeight) / 2;
      const x = clientX - left;
      const y = clientY - top;
      if (x < 0 || y < 0 || x > contentWidth || y > contentHeight) return null;
      return {
        x: Math.max(0, Math.min(Math.round(x / scale), screen.width)),
        y: Math.max(0, Math.min(Math.round(y / scale), screen.height)),
      };
    },
    subscribe(listener) {
      const status = (): SharedBrowserNekoStatus => {
        if (client.state.connection.status === 'disconnected' || transportStatus === 'unavailable') return 'disconnected';
        return client.connected && transportStatus === 'connected' ? 'connected' : 'connecting';
      };
      const notify = () => listener(status());
      notify();
      const unsubscribeStore = client.store.subscribe(
        (state) => state.connection.status,
        notify,
      );
      const unsubscribeTransport = client.transport.on('state', notify);
      return () => {
        unsubscribeStore();
        unsubscribeTransport();
      };
    },
    subscribeMedia(listener) {
      const video = mediaElement;
      let playing = Boolean(video && !video.paused && video.readyState >= 2 && video.videoWidth > 0);
      let timedOut = false;
      let timer: number | undefined;
      let connectionTimer: number | undefined;
      let connectionTimedOut = false;
      let lastMediaTime = video?.currentTime ?? 0;
      let lastProgressAt = performance.now();
      const clearTimer = () => {
        if (timer !== undefined) window.clearTimeout(timer);
        timer = undefined;
      };
      const clearConnectionTimer = () => {
        if (connectionTimer !== undefined) window.clearTimeout(connectionTimer);
        connectionTimer = undefined;
      };
      const notify = () => {
        if (disposed) return;
        if (transportFailed) {
          clearTimer();
          clearConnectionTimer();
          listener('failed');
        } else if (transportStatus !== 'connected') {
          clearTimer();
          timedOut = false;
          playing = false;
          if (!connectionTimedOut && connectionTimer === undefined) {
            connectionTimer = window.setTimeout(() => {
              connectionTimer = undefined;
              connectionTimedOut = true;
              notify();
            }, CONNECTION_READINESS_TIMEOUT_MS);
          }
          listener(connectionTimedOut ? 'failed' : 'waiting');
        } else if (playing && video && !video.paused && video.readyState >= 2 && video.videoWidth > 0) {
          clearConnectionTimer();
          connectionTimedOut = false;
          clearTimer();
          timedOut = false;
          listener('playing');
        } else {
          clearConnectionTimer();
          connectionTimedOut = false;
          if (!timedOut && timer === undefined) {
            timer = window.setTimeout(() => {
              timer = undefined;
              timedOut = true;
              notify();
            }, VIDEO_READINESS_TIMEOUT_MS);
          }
          listener(timedOut ? 'stalled' : 'waiting');
        }
      };
      const onPlaying = () => {
        playing = true;
        lastProgressAt = performance.now();
        lastMediaTime = video?.currentTime ?? lastMediaTime;
        if (transportStatus === 'connected') transportFailed = false;
        notify();
      };
      const onWaiting = () => { playing = false; notify(); };
      const onTimeUpdate = () => {
        const currentTime = video?.currentTime ?? lastMediaTime;
        if (currentTime > lastMediaTime) {
          lastProgressAt = performance.now();
          if (transportStatus === 'connected' && video && !video.paused &&
            video.readyState >= 2 && video.videoWidth > 0 && (transportFailed || !playing)) {
            transportFailed = false;
            playing = true;
            notify();
          }
        }
        lastMediaTime = currentTime;
      };
      // Some live streams freeze without emitting a waiting or stalled event.
      const watchdog = window.setInterval(() => {
        const now = performance.now();
        if (!video || document.hidden || transportStatus !== 'connected' || video.paused) {
          lastProgressAt = now;
          lastMediaTime = video?.currentTime ?? 0;
          return;
        }
        if (video.currentTime > lastMediaTime) {
          onTimeUpdate();
        } else if (playing && now - lastProgressAt >= VIDEO_READINESS_TIMEOUT_MS) {
          playing = false;
          timedOut = true;
          notify();
        }
      }, 3_000);
      const onVisibility = () => {
        lastProgressAt = performance.now();
        lastMediaTime = video?.currentTime ?? lastMediaTime;
      };
      document.addEventListener('visibilitychange', onVisibility);
      video?.addEventListener('playing', onPlaying);
      video?.addEventListener('timeupdate', onTimeUpdate);
      video?.addEventListener('waiting', onWaiting);
      video?.addEventListener('stalled', onWaiting);
      video?.addEventListener('pause', onWaiting);
      video?.addEventListener('emptied', onWaiting);
      video?.addEventListener('resize', notify);
      const stopState = client.transport.on('state', () => {
        if (transportStatus === 'connected' && video && !video.paused && video.readyState >= 2 && video.videoWidth > 0) {
          playing = true;
        }
        notify();
      });
      const stopError = client.transport.on('error', notify);
      notify();
      return () => {
        window.clearInterval(watchdog);
        document.removeEventListener('visibilitychange', onVisibility);
        clearTimer();
        clearConnectionTimer();
        stopState();
        stopError();
        video?.removeEventListener('playing', onPlaying);
        video?.removeEventListener('timeupdate', onTimeUpdate);
        video?.removeEventListener('waiting', onWaiting);
        video?.removeEventListener('stalled', onWaiting);
        video?.removeEventListener('pause', onWaiting);
        video?.removeEventListener('emptied', onWaiting);
        video?.removeEventListener('resize', notify);
      };
    },
    async retryPlayback() {
      if (disposed || !mediaElement?.srcObject) return false;
      try {
        // Invoke directly from the user's click so browser autoplay policies allow playback.
        await client.play();
        return !mediaElement.paused && mediaElement.readyState >= 2 && mediaElement.videoWidth > 0;
      } catch {
        return false;
      }
    },
    subscribeAudioMuted(listener) {
      const video = mediaElement;
      const notify = () => listener(!video || video.muted || video.volume === 0);
      notify();
      video?.addEventListener('volumechange', notify);
      return () => video?.removeEventListener('volumechange', notify);
    },
    async setAudioMuted(muted) {
      if (disposed || !mediaElement) throw new Error('Browser audio is unavailable.');
      if (muted) client.mute();
      else {
        if (mediaElement.volume === 0) client.setVolume(1);
        client.unmute();
        if (mediaElement.paused) await client.play();
        if (mediaElement.muted || mediaElement.volume === 0) throw new Error('Your browser blocked audio. Try enabling it again.');
      }
    },
    dispose: cleanUp,
  };
}
