'use client';

import { useEffect, useRef } from 'react';
import type { LocalAudioTrack, LocalVideoTrack, RemoteAudioTrack, RemoteVideoTrack } from 'livekit-client';
import type { DirectCallMediaSession } from './media-session';
import styles from './direct-call-panel.module.css';

function CallVideo({ track, label, muted }: { track: LocalVideoTrack | RemoteVideoTrack; label: string; muted: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => { track.detach(element); element.srcObject = null; };
  }, [track]);
  return <video ref={ref} className={styles.video} autoPlay playsInline muted={muted} aria-label={label} />;
}

function CallAudio({ track }: { track: LocalAudioTrack | RemoteAudioTrack }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => { track.detach(element); element.srcObject = null; };
  }, [track]);
  return <audio ref={ref} autoPlay aria-label="Call participant audio" />;
}

/** Re-render when the controller reports a media revision. */
export function DirectCallMedia({ media, video }: { media: DirectCallMediaSession; video: boolean; revision: number }) {
  const remote = [...media.room.remoteParticipants.values()][0];
  const audio = remote?.getTrackPublication(media.sources.Microphone)?.audioTrack;
  const remoteVideo = remote?.getTrackPublication(media.sources.Camera)?.videoTrack;
  const localVideo = media.room.localParticipant.getTrackPublication(media.sources.Camera)?.videoTrack;
  return <>
    {audio && <CallAudio track={audio} />}
    {video && <div className={styles.videos}>
      {remoteVideo && !remote?.getTrackPublication(media.sources.Camera)?.isMuted && <CallVideo track={remoteVideo} label="Remote video" muted />}
      {localVideo && <CallVideo track={localVideo} label="Your video" muted />}
    </div>}
  </>;
}
