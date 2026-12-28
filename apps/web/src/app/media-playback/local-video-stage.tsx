'use client';

import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ThemeSelect } from '../ui/theme-select';
import { PlaybackPictureInPictureControl } from './playback-picture-in-picture-control';
import styles from './local-video-stage.module.css';

const rates = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

function clock(seconds: number): string {
  const total = Number.isFinite(seconds) ? Math.max(0, Math.floor(seconds)) : 0;
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  return `${hours ? `${hours}:${String(minutes).padStart(2, '0')}` : minutes}:${String(total % 60).padStart(2, '0')}`;
}

export function LocalVideoStage({ videoRef, children, pictureInPictureEnabled = false }: {
  videoRef: RefObject<HTMLVideoElement | null>;
  children: ReactNode;
  pictureInPictureEnabled?: boolean;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ playing: false, time: 0, duration: 0, volume: 1, muted: false, rate: 1 });
  const [fullscreen, setFullscreen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const refresh = () => setState({
      playing: !video.paused && !video.ended,
      time: Number.isFinite(video.currentTime) ? video.currentTime : 0,
      duration: Number.isFinite(video.duration) ? video.duration : 0,
      volume: video.volume,
      muted: video.muted,
      rate: video.playbackRate,
    });
    const events = ['play', 'pause', 'ended', 'timeupdate', 'durationchange', 'loadedmetadata', 'emptied', 'volumechange', 'ratechange'];
    events.forEach(event => video.addEventListener(event, refresh));
    refresh();
    return () => events.forEach(event => video.removeEventListener(event, refresh));
  }, [videoRef]);

  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === stage.current);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    setError('');
    if (video.paused || video.ended) {
      if (video.ended) video.currentTime = 0;
      void video.play().catch(() => setError('This video could not start on this device.'));
    } else video.pause();
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === stage.current) await document.exitFullscreen();
      else if (stage.current?.requestFullscreen) await stage.current.requestFullscreen();
      else setError('Fullscreen is unavailable in this browser.');
    } catch { setError('Fullscreen could not be opened.'); }
  }

  return <div className={styles.stage} ref={stage}>
    {children}
    <div className={styles.controls} aria-label="Video playback controls">
      <input className={styles.seek} type="range" aria-label="Video position" min={0} max={state.duration || 1} step={0.1}
        value={Math.min(state.time, state.duration || 1)} disabled={!state.duration}
        onChange={event => { if (videoRef.current) videoRef.current.currentTime = Number(event.currentTarget.value); }} />
      <button type="button" onClick={togglePlay}>{state.playing ? 'Pause' : 'Play'}</button>
      <span className={styles.clock}>{clock(state.time)} / {clock(state.duration)}</span>
      <button type="button" onClick={() => { if (videoRef.current) videoRef.current.muted = !videoRef.current.muted; }}>
        {state.muted ? 'Unmute' : 'Mute'}
      </button>
      <input className={styles.volume} type="range" aria-label="Video volume" min={0} max={1} step={0.01}
        value={state.muted ? 0 : state.volume} onChange={event => {
          if (!videoRef.current) return;
          videoRef.current.volume = Number(event.currentTarget.value);
          videoRef.current.muted = false;
        }} />
      <ThemeSelect aria-label="Video playback speed" value={state.rate} onChange={event => {
        if (videoRef.current) videoRef.current.playbackRate = Number(event.currentTarget.value);
      }}>{rates.map(rate => <option key={rate} value={rate}>{rate}×</option>)}</ThemeSelect>
      <button type="button" onClick={() => void toggleFullscreen()}>{fullscreen ? 'Exit fullscreen' : 'Fullscreen'}</button>
      <PlaybackPictureInPictureControl videoRef={videoRef} enabled={pictureInPictureEnabled} />
    </div>
    {error && <p className={styles.error} role="status">{error}</p>}
  </div>;
}
