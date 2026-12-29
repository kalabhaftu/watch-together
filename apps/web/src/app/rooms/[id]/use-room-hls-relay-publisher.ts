'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { RoomHlsRelayPublisher } from '../../media-playback/client-transcoding/room-hls-relay-publisher';
import type { ClientTranscoder } from '../../media-playback/client-transcoding/client-transcoder';

type Capture = { video: HTMLVideoElement; stream: MediaStream | null; publisher: RoomHlsRelayPublisher | null;
  url: string | null; timer: number | null; abort: AbortController; master: string | null; observed: boolean;
  transcoder: ClientTranscoder | null };
type Capturable = HTMLVideoElement & { captureStream?: () => MediaStream };

export function useRoomHlsRelayPublisher(roomId: string, currentSourceUrl: string | null) {
  const active = useRef<Capture | null>(null);
  const generation = useRef(0);
  const [phase, setPhase] = useState<'idle' | 'starting' | 'publishing'>('idle');
  const [error, setError] = useState('');
  const dispose = useCallback(() => {
    generation.current++;
    const c = active.current;
    active.current = null;
    if (!c) return;
    c.abort.abort();
    if (c.timer !== null) window.clearInterval(c.timer);
    if (c.publisher) void c.publisher.stop();
    c.stream?.getTracks().forEach(t => t.stop());
    c.transcoder?.stop();
    c.video.pause(); c.video.removeAttribute('src'); c.video.load(); c.video.remove();
    if (c.url) URL.revokeObjectURL(c.url);
  }, []);
  const stop = useCallback(() => { dispose(); setPhase('idle'); }, [dispose]);
  useEffect(() => () => dispose(), [dispose, roomId]);
  useEffect(() => {
    const c = active.current;
    if (!c?.master) return;
    if (currentSourceUrl === c.master) c.observed = true;
    else if (c.observed) stop();
  }, [currentSourceUrl, stop]);
  const start = useCallback(async (source: Blob | string, reference: HTMLVideoElement, audioTrackId?: number): Promise<string | null> => {
    dispose(); const currentGeneration = generation.current; setError(''); setPhase('starting');
    try {
      if (reference.paused || reference.ended) throw new Error('Play the local video first.');
      if (typeof source === 'string' && (new URL(source).protocol !== 'blob:' || new URL(source).origin !== location.origin))
        throw new Error('Select a local video first.');
      const url = typeof source === 'string' ? null : URL.createObjectURL(source);
      const video = document.createElement('video');
      video.muted = true; video.playsInline = true; video.preload = 'auto';
      video.style.cssText = 'position:fixed;left:-10000px;top:0;width:2px;height:2px;pointer-events:none';
      document.body.appendChild(video);
      const c: Capture = { video, url, stream: null, publisher: null, timer: null, abort: new AbortController(),
        master: null, observed: false, transcoder: null };
      active.current = c;
      const initial = reference.getAttribute('src') || reference.currentSrc;
      const startTime = Number.isFinite(reference.currentTime) ? Math.max(0, reference.currentTime) : 0;
      const convert = async () => {
        const { ClientTranscoder, isClientTranscodeSupported } = await import('../../media-playback/client-transcoding/client-transcoder');
        if (c.abort.signal.aborted) return;
        if (!isClientTranscodeSupported()) throw new Error('This browser cannot convert the local video.');
        video.removeAttribute('src');
        c.transcoder = new ClientTranscoder({
          source: typeof source === 'string' ? source : new File([source], 'local-video'), video, startTime, audioTrackId,
          onError: () => { if (active.current === c) { stop(); setError('Local video conversion failed.'); } },
        });
        await c.transcoder.start();
        if (!c.abort.signal.aborted) await video.play();
      };
      if (audioTrackId !== undefined) await convert();
      else try {
        await new Promise<void>((resolve, reject) => {
          const timer = window.setTimeout(() => finish(false), 15000);
          const ready = () => finish(true), fail = () => finish(false);
          function finish(ok: boolean) {
            clearTimeout(timer); video.removeEventListener('loadedmetadata', ready); video.removeEventListener('error', fail);
            c.abort.signal.removeEventListener('abort', fail);
            if (ok) resolve(); else reject(new Error('The local video could not be opened.'));
          }
          video.addEventListener('loadedmetadata', ready, { once: true }); video.addEventListener('error', fail, { once: true });
          c.abort.signal.addEventListener('abort', fail, { once: true }); video.src = url ?? source as string;
        });
        video.currentTime = Math.min(startTime, Number.isFinite(video.duration) ? video.duration : startTime);
        await video.play();
      } catch {
        if (c.abort.signal.aborted) return null;
        await convert();
      }
      if (c.abort.signal.aborted) return null;
      const capture = (video as Capturable).captureStream;
      if (!capture) throw new Error('This browser cannot capture local video.');
      c.stream = capture.call(video);
      if (!c.stream.getVideoTracks().length) throw new Error('The local video could not be captured.');
      c.publisher = new RoomHlsRelayPublisher(roomId, c.stream, () => {
        if (active.current === c) { stop(); setError('HLS publishing stopped unexpectedly.'); }
      });
      const master = await c.publisher.start();
      if (c.abort.signal.aborted) return null;
      c.master = master; c.observed = currentSourceUrl === master;
      c.timer = window.setInterval(() => {
        if (video.ended) { stop(); return; }
        if ((reference.getAttribute('src') || reference.currentSrc) !== initial) return;
        if (reference.ended) { stop(); return; }
        if (reference.paused && !video.paused) video.pause();
        if (!reference.paused && video.paused) void video.play().catch(() => { stop(); setError('Capture stopped.'); });
        if (Math.abs(reference.currentTime - video.currentTime) > .5) video.currentTime = reference.currentTime;
        video.playbackRate = reference.playbackRate;
      }, 500);
      setPhase('publishing'); return master;
    } catch (cause) {
      if (generation.current !== currentGeneration) return null;
      dispose(); setPhase('idle'); setError(cause instanceof Error ? cause.message : 'HLS publishing failed.'); return null;
    }
  }, [currentSourceUrl, dispose, roomId, stop]);
  return { phase, error, start, stop };
}
