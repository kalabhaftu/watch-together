import { useAutoDismiss } from '../use-auto-dismiss';
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Room,
  RoomEvent,
  Track,
  type LocalTrackPublication,
  type LocalVideoTrack,
  type VideoCaptureOptions,
} from 'livekit-client';
import { roomCameraErrorMessage } from './room-camera-errors';
import type { RoomCameraOperationRunner } from './use-room-camera-operations';

export function useRoomCamera(room: Room, runOperation: RoomCameraOperationRunner) {
  const [cameraEnabled, setCameraEnabled] = useState(false);
  const [localCameraTrack, setLocalCameraTrack] = useState<LocalVideoTrack | null>(null);
  const [switchingCamera, setSwitchingCamera] = useState(false);
  const [error, setError] = useState('');
  useAutoDismiss(error, () => setError(''), 10_000);
  const mountedRef = useRef(false);
  const resetCameraRef = useRef<() => Promise<boolean | undefined>>(() => Promise.resolve(false));

  useEffect(() => {
    mountedRef.current = true;

    const onLocalTrackPublished = (publication: LocalTrackPublication) => {
      if (publication.source !== Track.Source.Camera || !mountedRef.current) return;
      const track = publication.videoTrack;
      if (track) setLocalCameraTrack(track as LocalVideoTrack);
      setCameraEnabled(Boolean(track && !publication.isMuted));
    };
    const onLocalTrackUnpublished = (publication: LocalTrackPublication) => {
      if (publication.source !== Track.Source.Camera || !mountedRef.current) return;
      setLocalCameraTrack(null);
      setCameraEnabled(false);
    };

    room.on(RoomEvent.LocalTrackPublished, onLocalTrackPublished);
    room.on(RoomEvent.LocalTrackUnpublished, onLocalTrackUnpublished);

    const localPublication = room.localParticipant.getTrackPublication(Track.Source.Camera);
    const localTrack = localPublication?.videoTrack;
    if (localTrack && !localPublication?.isMuted) {
      setLocalCameraTrack(localTrack as LocalVideoTrack);
      setCameraEnabled(true);
    }

    return () => {
      mountedRef.current = false;
      room.off(RoomEvent.LocalTrackPublished, onLocalTrackPublished);
      room.off(RoomEvent.LocalTrackUnpublished, onLocalTrackUnpublished);
    };
  }, [room]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(''), 8_000);
    return () => window.clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    if (!localCameraTrack) return;
    const mediaTrack = localCameraTrack.mediaStreamTrack;
    const onEnded = () => {
      if (!mountedRef.current || localCameraTrack.mediaStreamTrack !== mediaTrack) return;
      const wasEnabled = room.localParticipant.isCameraEnabled;
      setLocalCameraTrack(null);
      setCameraEnabled(false);
      void resetCameraRef.current().then((cameraStopped) => {
        if (!mountedRef.current || !wasEnabled) return;
        setError(cameraStopped
          ? 'Camera access ended. Check the camera connection or browser permission, then turn it on again.'
          : 'Camera access ended and the previous capture could not be reset. Turn the camera off, then retry.');
      });
      if (!wasEnabled) {
        setError('Camera access ended. Check the camera connection or browser permission, then turn it on again.');
      }
    };
    mediaTrack.addEventListener('ended', onEnded);
    return () => mediaTrack.removeEventListener('ended', onEnded);
  }, [localCameraTrack, room]);

  const setCamera = useCallback((
    enable: boolean,
    captureOptions?: VideoCaptureOptions,
    discardPublicationOnDisable = false,
  ) => {
    setSwitchingCamera(true);
    setError('');

    const operation = runOperation(async () => {
      try {
        if (enable && !navigator.mediaDevices?.getUserMedia) {
          throw Object.assign(new Error('Media capture unavailable'), { name: 'MediaUnavailableError' });
        }

        if (enable) {
          const publication = room.localParticipant.getTrackPublication(Track.Source.Camera);
          const existingTrack = publication?.videoTrack;
          const trackEnded = existingTrack?.mediaStreamTrack.readyState === 'ended';
          if (existingTrack && (trackEnded || publication?.isMuted)) {
            await room.localParticipant.unpublishTrack(existingTrack);
          }
        }

        if (!enable && discardPublicationOnDisable) {
          const existingTrack = room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack;
          if (existingTrack) await room.localParticipant.unpublishTrack(existingTrack);
        }

        await room.localParticipant.setCameraEnabled(enable, enable ? captureOptions : undefined);
        if (!mountedRef.current) return;

        const publication = room.localParticipant.getTrackPublication(Track.Source.Camera);
        const track = publication?.videoTrack;
        const active = room.localParticipant.isCameraEnabled;
        if (enable && (!active || !track)) {
          setLocalCameraTrack(null);
          setCameraEnabled(false);
          setError('The camera could not start. Check that it is connected and available, then try again.');
          return false;
        }
        setLocalCameraTrack(active && track ? track as LocalVideoTrack : null);
        setCameraEnabled(active);
        return active === enable;
      } catch (cause) {
        if (!enable) {
          room.localParticipant.getTrackPublication(Track.Source.Camera)?.videoTrack?.stop();
        }
        if (!mountedRef.current) return false;
        setLocalCameraTrack(null);
        setCameraEnabled(false);
        setError(roomCameraErrorMessage(cause));
        return false;
      }
    });
    return operation.finally(() => {
      if (mountedRef.current) setSwitchingCamera(false);
    });
  }, [room, runOperation]);
  const turnCameraOff = useCallback(() => setCamera(false, undefined, true), [setCamera]);
  resetCameraRef.current = turnCameraOff;

  const toggleCamera = useCallback(
    (captureOptions?: VideoCaptureOptions) => setCamera(!cameraEnabled, captureOptions),
    [cameraEnabled, setCamera],
  );

  return {
    cameraEnabled,
    localCameraTrack,
    switchingCamera,
    error,
    toggleCamera,
    turnCameraOff,
  };
}
