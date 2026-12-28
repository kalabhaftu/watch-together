import { useEffect, useRef, useState } from 'react';
import { RoomP2pSession } from './desktop-peer-session';

export function useDesktopPeerPlayback({ roomId, ownerId, isOwner, fingerprint, revision, file }: {
  roomId: string; ownerId: string; isOwner: boolean; fingerprint: string | null;
  revision: number | null; file: File | null;
}) {
  const key = fingerprint ? roomId + ':' + fingerprint : null;
  const [requested, setRequested] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<'off' | 'hosting' | 'connecting' | 'connected' | 'error'>('off');
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const sessionRef = useRef<RoomP2pSession | null>(null);
  const revisionRef = useRef(revision);
  const hasRevision = revision !== null;

  useEffect(() => {
    revisionRef.current = revision;
    if (revision !== null && sessionRef.current && !sessionRef.current.updateRevision(revision))
      setAttempt((value) => value + 1);
  }, [revision]);

  useEffect(() => {
    setMediaUrl(null); setError('');
    if (requested && requested !== key) setRequested(null);
    const currentRevision = revisionRef.current;
    if (!key || requested !== key || !fingerprint || !hasRevision || currentRevision === null || (isOwner && !file)) {
      setPhase('off'); return;
    }
    let active = true;
    const session = new RoomP2pSession({
      roomId, ownerId: ownerId.toLowerCase(), isOwner, fingerprint, revision: currentRevision, file,
      onReady(url) { if (active) { setMediaUrl(url); setPhase('connected'); } },
      onError(message) { if (active) { setMediaUrl(null); setError(message); setPhase('error'); } },
    });
    sessionRef.current = session;
    setPhase(isOwner ? 'hosting' : 'connecting');
    void session.start();
    return () => { active = false; session.stop(); if (sessionRef.current === session) sessionRef.current = null; };
  }, [key, requested, fingerprint, hasRevision, roomId, ownerId, isOwner, file, attempt]);

  return {
    phase, mediaUrl, error,
    start() { if (key && (!isOwner || file)) { setRequested(key); setAttempt((value) => value + 1); } },
    stop() { setRequested(null); },
  };
}
