import { useEffect, useRef } from 'react';
import type { RemoteAudioTrack, RemoteVideoTrack } from 'livekit-client';

function DesktopPlaybackRemoteVideo({ track }: { track: RemoteVideoTrack }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    track.attach(video);
    return () => {
      track.detach(video);
      video.srcObject = null;
    };
  }, [track]);

  return <video className="desktop-playback-stream-video" ref={videoRef} autoPlay playsInline aria-label="Host video stream" />;
}

function DesktopPlaybackRemoteAudio({ track }: { track: RemoteAudioTrack }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    track.attach(audio);
    return () => {
      track.detach(audio);
      audio.srcObject = null;
    };
  }, [track]);

  return <audio ref={audioRef} autoPlay aria-label="Host video audio" />;
}

export function DesktopPlaybackStreamMedia({
  videoTracks,
  audioTracks,
}: {
  videoTracks: RemoteVideoTrack[];
  audioTracks: RemoteAudioTrack[];
}) {
  return (
    <div className="desktop-playback-stream-media" aria-label="Host playback stream">
      {videoTracks.map((track) => <DesktopPlaybackRemoteVideo key={track.sid} track={track} />)}
      {audioTracks.map((track) => <DesktopPlaybackRemoteAudio key={track.sid} track={track} />)}
    </div>
  );
}
