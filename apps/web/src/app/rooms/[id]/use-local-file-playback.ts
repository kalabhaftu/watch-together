'use client';

import { useEffect, useRef, useState } from 'react';
import type { PlaybackSnapshot, PlaybackSource } from '../../playback-contracts';
import { PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM } from '../../../../../../packages/contracts/room-playback';
import { fingerprintLocalVideoFile } from '../../../../../../packages/contracts/local-file-fingerprint';

type SelectedLocalFile = { file: File; source: PlaybackSource };

export function useLocalFilePlayback(playback: PlaybackSnapshot | null) {
  const generationRef = useRef(0);
  const [selection, setSelection] = useState<SelectedLocalFile | null>(null);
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
    setSelection(null);
    setError('');
    if (!file) {
      setFingerprinting(false);
      return;
    }
    setFingerprinting(true);
    try {
      const digestHex = await fingerprintLocalVideoFile(file);
      if (generation !== generationRef.current) return;
      setSelection({
        file,
        source: { kind: 'local-file', fingerprint: { algorithm: PLAYBACK_LOCAL_FILE_FINGERPRINT_ALGORITHM, digestHex } },
      });
    } catch (cause) {
      if (generation !== generationRef.current) return;
      setError(cause instanceof Error ? cause.message : 'This browser could not fingerprint the selected file.');
    } finally {
      if (generation === generationRef.current) setFingerprinting(false);
    }
  }

  function clear() {
    generationRef.current += 1;
    setSelection(null);
    setFingerprinting(false);
    setError('');
  }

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
