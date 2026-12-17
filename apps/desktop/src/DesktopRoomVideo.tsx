import { useEffect, useRef } from 'react';
import type { RemoteVideoTrack } from 'livekit-client';

type DesktopRoomVideoProps = {
  track: RemoteVideoTrack | MediaStreamTrack;
  label: string;
  local?: boolean;
};

function isLiveKitVideoTrack(track: DesktopRoomVideoProps['track']): track is RemoteVideoTrack {
  return 'attach' in track && typeof track.attach === 'function';
}

export function DesktopRoomVideo({ track, label, local = false }: DesktopRoomVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (isLiveKitVideoTrack(track)) {
      track.attach(video);
      return () => { track.detach(video); };
    }
    const stream = new MediaStream([track]);
    video.srcObject = stream;
    return () => {
      if (video.srcObject === stream) video.srcObject = null;
    };
  }, [track]);

  return (
    <figure className={`desktop-room-video${local ? ' is-local' : ''}`}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={local}
        aria-label={label}
        className="desktop-room-video-frame"
      />
      <figcaption>{label}</figcaption>
    </figure>
  );
}
