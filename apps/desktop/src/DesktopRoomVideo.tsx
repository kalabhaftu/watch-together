import { useEffect, useRef, useState } from 'react';
import type { RemoteVideoTrack } from 'livekit-client';
import { FullScreenIcon, Maximize01Icon, Minimize01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';

type DesktopRoomVideoProps = {
  track: RemoteVideoTrack | MediaStreamTrack;
  label: string;
  local?: boolean;
  kind?: 'camera' | 'screen';
};

function isLiveKitVideoTrack(track: DesktopRoomVideoProps['track']): track is RemoteVideoTrack {
  return 'attach' in track && typeof track.attach === 'function';
}

export function DesktopRoomVideo({ track, label, local = false, kind = 'camera' }: DesktopRoomVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const figureRef = useRef<HTMLElement>(null);
  const [focused, setFocused] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  useEffect(() => {
    const update = () => setFullscreen(document.fullscreenElement === figureRef.current);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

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
    <figure ref={figureRef} className={`desktop-room-video is-${kind}${local ? ' is-local' : ''}${focused ? ' is-focused' : ''}`}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={local}
        aria-label={label}
        className="desktop-room-video-frame"
      />
      <figcaption>{label}</figcaption>
      <div className="desktop-room-video-actions">
        <button className="icon-button" type="button" aria-label={focused ? 'Show all shares' : `Enlarge ${label}`}
          title={focused ? 'Show all shares' : 'Enlarge'} aria-pressed={focused} onClick={() => setFocused(!focused)}>
          <HugeiconsIcon icon={focused ? Minimize01Icon : Maximize01Icon} size={18} aria-hidden />
        </button>
        {typeof document !== 'undefined' && document.fullscreenEnabled && (
          <button className="icon-button" type="button" aria-label={fullscreen ? 'Exit fullscreen' : `Fullscreen ${label}`}
            title={fullscreen ? 'Exit fullscreen' : 'Fullscreen'} onClick={() => {
              if (document.fullscreenElement === figureRef.current) void document.exitFullscreen().catch(() => {});
              else void figureRef.current?.requestFullscreen().catch(() => setFocused(true));
            }}>
            <HugeiconsIcon icon={FullScreenIcon} size={18} aria-hidden />
          </button>
        )}
      </div>
    </figure>
  );
}
