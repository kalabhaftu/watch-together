import { useEffect, useRef } from 'react';
import type { LocalAudioTrack, RemoteAudioTrack, LocalVideoTrack, RemoteVideoTrack } from 'livekit-client';
import type { DirectCallMediaSession } from './desktop-direct-call-media-session';

function CallVideo({ track, label }: { track: LocalVideoTrack | RemoteVideoTrack; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    track.attach(element);
    return () => { track.detach(element); element.srcObject = null; };
  }, [track]);
  return <video ref={ref} autoPlay playsInline muted aria-label={label} />;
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

export function DesktopDirectCallMedia({ media, video }: { media: DirectCallMediaSession; video: boolean; revision: number }) {
  const remote = [...media.room.remoteParticipants.values()][0];
  const audio = remote?.getTrackPublication(media.sources.Microphone)?.audioTrack;
  const remoteCamera = remote?.getTrackPublication(media.sources.Camera);
  const localVideo = media.room.localParticipant.getTrackPublication(media.sources.Camera)?.videoTrack;
  return <>
    {audio && <CallAudio track={audio} />}
    {video && <div className="desktop-direct-call-videos">
      {remoteCamera?.videoTrack && !remoteCamera.isMuted && <CallVideo track={remoteCamera.videoTrack} label="Remote video" />}
      {localVideo && <CallVideo track={localVideo} label="Your video" />}
    </div>}
  </>;
}
