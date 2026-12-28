import { useCallback, useEffect, useRef, useState } from 'react';
import { DesktopRoomHlsPublisher } from './desktop-room-hls-publisher';

type CapturableVideo = HTMLVideoElement & { captureStream?: () => MediaStream };
type Capture = {
  publisher: DesktopRoomHlsPublisher | null; video: HTMLVideoElement | null;
  stream: MediaStream | null; ownedUrl: string | null; master: string | null; observed: boolean;
  timer: number | null; cancelWait: (() => void) | null; detachEnded: (() => void) | null;
};

export function useDesktopRoomHlsPublisher(roomId: string, accountId: string, currentSourceUrl: string | null) {
  const active = useRef<Capture | null>(null);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'publishing'>('idle');
  const [error, setError] = useState('');
  const dispose = useCallback(() => {
    const capture = active.current;
    active.current = null;
    if (!capture) return;
    capture.cancelWait?.();
    capture.detachEnded?.();
    if (capture.timer !== null) window.clearInterval(capture.timer);
    if (capture.publisher) void capture.publisher.stop();
    capture.stream?.getTracks().forEach((track) => track.stop());
    if (capture.video) { capture.video.pause(); capture.video.removeAttribute('src'); capture.video.load(); capture.video.remove(); }
    if (capture.ownedUrl) URL.revokeObjectURL(capture.ownedUrl);
  }, []);
  const stop = useCallback(() => { dispose(); setPhase('idle'); }, [dispose]);
  useEffect(() => () => dispose(), [dispose, roomId, accountId]);
  useEffect(() => {
    const capture = active.current;
    if (!capture?.master) return;
    if (currentSourceUrl === capture.master) capture.observed = true;
    else if (capture.observed) stop();
  }, [currentSourceUrl, stop]);

  const publish = useCallback(async (capture: Capture, stream: MediaStream) => {
    if (active.current !== capture) return null;
    const publisher = new DesktopRoomHlsPublisher({ roomId, accountId }, stream, (cause) => {
      if (active.current === capture) { stop(); setError(cause.message); }
    });
    capture.publisher = publisher;
    const master = await publisher.start();
    if (active.current !== capture) { await publisher.stop(); return null; }
    capture.master = master;
    capture.observed = currentSourceUrl === master;
    setPhase('publishing');
    return master;
  }, [roomId, accountId, currentSourceUrl, stop]);

  const begin = useCallback(() => {
    dispose(); setError(''); setPhase('starting');
    const capture: Capture = { publisher: null, video: null, stream: null, ownedUrl: null, master: null, observed: false,
      timer: null, cancelWait: null, detachEnded: null };
    active.current = capture;
    return capture;
  }, [dispose]);
  const fail = useCallback((capture: Capture, cause: unknown) => {
    if (active.current === capture) {
      stop(); setError(cause instanceof Error ? cause.message : 'HLS publishing failed.');
    }
    return null;
  }, [stop]);

  // The caller retains ownership of an externally captured screen stream.
  const start = useCallback(async (stream: MediaStream) => {
    const capture = begin();
    try { return await publish(capture, stream); } catch (cause) { return fail(capture, cause); }
  }, [begin, publish, fail]);

  const startFile = useCallback(async (reference: HTMLVideoElement, file?: File | null) => {
    const capture = begin();
    try {
      if (reference.paused || reference.ended) throw new Error('Play the local video first.');
      const source = reference.getAttribute('src') || reference.currentSrc;
      if (!file && (!source || new URL(source).protocol !== 'blob:' || new URL(source).origin !== location.origin))
        throw new Error('Select a local video first.');
      const video = document.createElement('video');
      capture.video = video;
      video.muted = true; video.playsInline = true; video.preload = 'auto';
      capture.ownedUrl = file ? URL.createObjectURL(file) : null;
      const startTime = Math.max(0, Number.isFinite(reference.currentTime) ? reference.currentTime : 0);
      await new Promise<void>((resolve, reject) => {
        const timer = window.setTimeout(() => finish(false), 15_000);
        const ready = () => finish(true), failed = () => finish(false);
        function finish(ok: boolean) {
          window.clearTimeout(timer); video.removeEventListener('loadedmetadata', ready); video.removeEventListener('error', failed);
          capture.cancelWait = null;
          if (ok) resolve(); else reject(new Error('The local video could not be opened.'));
        }
        capture.cancelWait = failed;
        video.addEventListener('loadedmetadata', ready, { once: true });
        video.addEventListener('error', failed, { once: true });
        video.src = capture.ownedUrl ?? source;
      });
      if (active.current !== capture) return null;
      video.currentTime = Math.min(startTime, Number.isFinite(video.duration) ? video.duration : startTime);
      await video.play();
      if (active.current !== capture) return null;
      const captureStream = (video as CapturableVideo).captureStream;
      if (!captureStream) throw new Error('This desktop browser cannot capture local video.');
      capture.stream = captureStream.call(video);
      if (!capture.stream.getVideoTracks().length) throw new Error('The local video has no capturable video track.');
      const initialSource = reference.getAttribute('src') || reference.currentSrc;
      const ended = () => { if (active.current === capture) stop(); };
      video.addEventListener('ended', ended);
      capture.detachEnded = () => video.removeEventListener('ended', ended);
      capture.timer = window.setInterval(() => {
        if (active.current !== capture) return;
        if (video.ended) { stop(); return; }
        // The room player switches to a live timeline when the relay is published.
        if (capture.observed || (reference.getAttribute('src') || reference.currentSrc) !== initialSource) return;
        if (reference.ended) { stop(); return; }
        if (reference.paused && !video.paused) video.pause();
        if (!reference.paused && video.paused) void video.play().catch(() => {
          if (active.current === capture) { stop(); setError('Local video capture stopped.'); }
        });
        if (Math.abs(reference.currentTime - video.currentTime) > 0.5) video.currentTime = reference.currentTime;
        video.playbackRate = reference.playbackRate;
      }, 500);
      return await publish(capture, capture.stream);
    } catch (cause) { return fail(capture, cause); }
  }, [begin, publish, fail, stop]);

  return { phase, error, start, startFile, stop };
}
