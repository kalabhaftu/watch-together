'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlaybackSnapshot } from '../../playback-contracts';
import { PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM } from '../../../../../../packages/contracts/room-playback';
import { fingerprintLocalVideoFile } from '../../../../../../packages/contracts/local-file-fingerprint';
import { useLocalFilePlaybackSession, type SelectedLocalPlaybackFile } from '../local-file-playback-session';

export function useLocalFilePlayback(playback: PlaybackSnapshot | null, roomId: string) {
  const session = useLocalFilePlaybackSession();
  const generationRef = useRef(0);
  const [storedSelection, setStoredSelection] = useState<{ roomId: string; selection: SelectedLocalPlaybackFile | null }>(
    () => ({ roomId, selection: session.read(roomId) }),
  );
  const selection = storedSelection.roomId === roomId ? storedSelection.selection : session.read(roomId);
  const [fingerprinting, setFingerprinting] = useState(false);
  const [error, setError] = useState('');
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const currentFingerprint = playback?.source.kind === 'local-file'
    ? playback.source.fingerprint.digestHex
    : null;
  const isMatchingFile = Boolean(
    selection?.source.kind === 'local-file' &&
    currentFingerprint &&
    selection.source.fingerprint.digestHex === currentFingerprint,
  );

  useEffect(() => {
    if (!isMatchingFile || !selection) {
      setObjectUrl(null);
      return;
    }
    const url = URL.createObjectURL(selection.file);
    setObjectUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [isMatchingFile, selection]);

  useEffect(() => () => { generationRef.current += 1; }, []);

  async function selectFile(file: File | null) {
    const generation = ++generationRef.current;
    setStoredSelection({ roomId, selection: null });
    session.clear(roomId);
    setError('');
    if (!file) {
      setFingerprinting(false);
      return;
    }
    setFingerprinting(true);
    try {
      const digestHex = await fingerprintLocalVideoFile(file);
      if (generation !== generationRef.current) return;
      const nextSelection: SelectedLocalPlaybackFile = {
        file,
        source: { kind: 'local-file', fingerprint: { algorithm: PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM, digestHex } },
      };
      session.write(roomId, nextSelection);
      setStoredSelection({ roomId, selection: nextSelection });
    } catch (cause) {
      if (generation !== generationRef.current) return;
      setError(cause instanceof Error ? cause.message : 'This browser could not fingerprint the selected file.');
    } finally {
      if (generation === generationRef.current) setFingerprinting(false);
    }
  }

  const clear = useCallback(() => {
    generationRef.current += 1;
    session.clear(roomId);
    setStoredSelection({ roomId, selection: null });
    setFingerprinting(false);
    setError('');
  }, [roomId, session]);

  return {
    selection,
    fileName: selection?.file.name ?? '',
    fingerprinting,
    error,
    isMatchingFile,
    objectUrl: isMatchingFile ? objectUrl : null,
    selectFile,
    clear,
  };
}
