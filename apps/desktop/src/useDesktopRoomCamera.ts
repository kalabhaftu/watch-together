import { useCallback, useEffect, useRef, useState } from 'react';
import type { Room } from 'livekit-client';
import type { CameraCaptureQualityProfile } from '../../../packages/contracts/camera-capture-quality';
import { captureDesktopRoomCamera, stopDesktopRoomCapture } from './desktop-room-media-capture';
import { publishDesktopRoomMediaTrack, unpublishDesktopRoomMediaTrack } from './desktop-room-media-livekit';

type CameraSession = {
  room: Room;
  captureTrack: MediaStreamTrack;
  onEnded: () => void;
};

export function useDesktopRoomCamera(room: Room | null, enabled: boolean) {
  const [storedTrack, setStoredTrack] = useState<MediaStreamTrack | null>(null);
  const [activeProfile, setActiveProfile] = useState<CameraCaptureQualityProfile | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const roomRef = useRef(room);
  const enabledRef = useRef(enabled);
  const operationRef = useRef(0);
  const startingRef = useRef(false);
  const sessionRef = useRef<CameraSession | null>(null);

  roomRef.current = room;
  enabledRef.current = enabled;

  const releaseSession = useCallback((session: CameraSession) => {
    if (sessionRef.current !== session) return;
    sessionRef.current = null;
    session.captureTrack.removeEventListener('ended', session.onEnded);
    stopDesktopRoomCapture([session.captureTrack]);
    void unpublishDesktopRoomMediaTrack(session.room, session.captureTrack);
    startingRef.current = false;
    setStoredTrack(null);
    setActiveProfile(null);
    setStarting(false);
  }, []);

  const stopCamera = useCallback(async (): Promise<boolean> => {
    operationRef.current += 1;
    startingRef.current = false;
    setStarting(false);
    const session = sessionRef.current;
    if (session) releaseSession(session);
    setError('');
    return session !== null && session.captureTrack.readyState === 'ended';
  }, [releaseSession]);

  const startCamera = useCallback(async (deviceId: string, profile: CameraCaptureQualityProfile) => {
    const roomAtStart = roomRef.current;
    if (!enabledRef.current || !roomAtStart || roomAtStart.state !== 'connected' || sessionRef.current || startingRef.current) return;
    const operation = ++operationRef.current;
    startingRef.current = true;
    setStarting(true);
    setError('');
    let captureTrack: MediaStreamTrack | null = null;

    try {
      captureTrack = await captureDesktopRoomCamera(deviceId, profile);
      if (operation !== operationRef.current || roomRef.current !== roomAtStart || !enabledRef.current || roomAtStart.state !== 'connected') {
        stopDesktopRoomCapture([captureTrack]);
        return;
      }

      await publishDesktopRoomMediaTrack(roomAtStart, captureTrack, 'camera');
      if (operation !== operationRef.current || roomRef.current !== roomAtStart || !enabledRef.current || roomAtStart.state !== 'connected') {
        stopDesktopRoomCapture([captureTrack]);
        await unpublishDesktopRoomMediaTrack(roomAtStart, captureTrack);
        return;
      }
      if (captureTrack.readyState !== 'live') throw new Error('The camera stopped before it could be shared. Choose Turn camera on to try again.');

      const session: CameraSession = {
        room: roomAtStart,
        captureTrack,
        onEnded: () => {
          if (sessionRef.current === session) releaseSession(session);
        },
      };
      sessionRef.current = session;
      captureTrack.addEventListener('ended', session.onEnded, { once: true });
      setStoredTrack(captureTrack);
      setActiveProfile(profile);
    } catch (cause) {
      if (captureTrack) stopDesktopRoomCapture([captureTrack]);
      if (captureTrack) await unpublishDesktopRoomMediaTrack(roomAtStart, captureTrack);
      if (operation === operationRef.current && roomRef.current === roomAtStart && enabledRef.current) {
        setError(cause instanceof Error ? cause.message : 'Camera capture could not start. Check camera permissions and try again.');
      }
    } finally {
      if (operation === operationRef.current) {
        startingRef.current = false;
        setStarting(false);
      }
    }
  }, [releaseSession]);

  useEffect(() => {
    if (!enabled || !room) {
      operationRef.current += 1;
      startingRef.current = false;
      const session = sessionRef.current;
      if (session && (!room || session.room === room)) releaseSession(session);
      setStoredTrack(null);
      setActiveProfile(null);
      setStarting(false);
      return;
    }

    return () => {
      operationRef.current += 1;
      startingRef.current = false;
      const session = sessionRef.current;
      if (session?.room === room) releaseSession(session);
      setStarting(false);
    };
  }, [enabled, releaseSession, room]);

  useEffect(() => () => {
    operationRef.current += 1;
    const session = sessionRef.current;
    if (!session) return;
    sessionRef.current = null;
    session.captureTrack.removeEventListener('ended', session.onEnded);
    stopDesktopRoomCapture([session.captureTrack]);
    void unpublishDesktopRoomMediaTrack(session.room, session.captureTrack);
  }, []);

  return {
    track: enabled && room && sessionRef.current?.room === room ? storedTrack : null,
    activeProfile: enabled && room && sessionRef.current?.room === room ? activeProfile : null,
    starting,
    error,
    clearError: () => setError(''),
    startCamera,
    stopCamera,
  };
}
