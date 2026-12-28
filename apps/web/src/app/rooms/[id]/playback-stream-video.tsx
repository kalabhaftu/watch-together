'use client';

import { useEffect, useState, type RefObject } from 'react';
import type { RemoteAudioTrack, RemoteVideoTrack } from 'livekit-client';
import styles from './playback-stream.module.css';

export function PlaybackStreamVideo({
  videoTrack,
  audioTrack,
  videoRef,
  audioRef,
}: {
  videoTrack: RemoteVideoTrack | null;
  audioTrack: RemoteAudioTrack | null;
  videoRef: RefObject<HTMLVideoElement | null>;
  audioRef: RefObject<HTMLAudioElement | null>;
}) {
  const [audioBlocked, setAudioBlocked] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!videoTrack || !video) return;
    videoTrack.attach(video);
    return () => {
      videoTrack.detach(video);
      video.srcObject = null;
    };
  }, [videoRef, videoTrack]);

  useEffect(() => {
    const audio = audioRef.current;
    let current = true;
    setAudioBlocked(false);
    if (!audioTrack || !audio) return () => { current = false; };
    audioTrack.attach(audio);
    void audio.play().then(() => {
      if (current) setAudioBlocked(false);
    }).catch(() => {
      if (current) setAudioBlocked(true);
    });
    return () => {
      current = false;
      audioTrack.detach(audio);
      audio.srcObject = null;
    };
  }, [audioRef, audioTrack, videoTrack]);

  async function enableAudio() {
    const audio = audioRef.current;
    if (!audio) return;
    audio.muted = false;
    try {
      await audio.play();
      setAudioBlocked(false);
    } catch {
      setAudioBlocked(true);
    }
  }

  if (!videoTrack) {
    return <div className={styles.waiting} role="status">Connected to the host. Waiting for the host to start streaming.</div>;
  }

  return (
    <div className={styles.surface}>
      <video ref={videoRef} className={styles.video} autoPlay playsInline aria-label="Host’s streamed local video" />
      {audioTrack ? (
        <>
          <audio ref={audioRef} autoPlay className={styles.audio} aria-label="Audio from host playback" />
          {audioBlocked ? <div className={styles.audioControl}>
            <button className="button-secondary" type="button" onClick={() => void enableAudio()}>Enable host audio</button>
          </div> : null}
        </>
      ) : <p className={styles.audioNote}>The host stream does not currently include audio.</p>}
    </div>
  );
}
