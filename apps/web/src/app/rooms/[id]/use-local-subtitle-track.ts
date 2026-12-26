'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchSubtitleFile } from '../../../../../../packages/browser-subtitles/fetch-subtitle-file';
import {
  convertSubtitleToWebVtt,
  MAX_SUBTITLE_FILE_BYTES,
  type SubtitleAppearance,
  type SubtitleFontSize,
} from '../../../../../../packages/contracts/subtitles';
import { useAutoDismiss } from './use-auto-dismiss';
import { useSubtitleDisplayPreferences } from './use-subtitle-display-preferences';

export type { SubtitleAppearance, SubtitleFontSize } from '../../../../../../packages/contracts/subtitles';

export function useLocalSubtitleTrack(mediaKey: string | null) {
  const [trackUrl, setTrackUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useAutoDismiss(error, () => setError(''), 8_000);
  const display = useSubtitleDisplayPreferences();
  const { enabled, fontSize, appearance, setFontSize, setAppearance } = display;
  const textTrackRef = useRef<TextTrack | null>(null);
  const readVersionRef = useRef(0);
  const requestRef = useRef<AbortController | null>(null);
  const enabledRef = useRef(true);

  useEffect(() => {
    enabledRef.current = enabled;
    if (textTrackRef.current) textTrackRef.current.mode = enabled ? 'showing' : 'disabled';
  }, [enabled]);

  useEffect(() => {
    if (!trackUrl) return;
    return () => URL.revokeObjectURL(trackUrl);
  }, [trackUrl]);

  useEffect(() => () => {
    requestRef.current?.abort();
    readVersionRef.current += 1;
  }, []);

  const clear = useCallback(() => {
    requestRef.current?.abort();
    requestRef.current = null;
    readVersionRef.current += 1;
    setLoading(false);
    setError('');
    setTrackUrl(null);
    setFileName('');
    textTrackRef.current = null;
  }, []);

  useEffect(() => {
    clear();
  }, [clear, mediaKey]);

  const selectFile = useCallback(async (file: File) => {
    requestRef.current?.abort();
    requestRef.current = null;
    const readVersion = ++readVersionRef.current;
    setError('');
    if (file.size > MAX_SUBTITLE_FILE_BYTES) {
      setLoading(false);
      setError('Subtitle files must be 5 MB or smaller.');
      return;
    }

    setLoading(true);
    try {
      const webVtt = convertSubtitleToWebVtt(file.name, await file.text());
      if (readVersion !== readVersionRef.current) return;
      const blob = new Blob([webVtt], { type: 'text/vtt;charset=utf-8' });
      setTrackUrl(URL.createObjectURL(blob));
      setFileName(file.name);
    } catch (selectionError) {
      if (readVersion !== readVersionRef.current) return;
      setError(selectionError instanceof Error ? selectionError.message : 'The subtitle file could not be read.');
    } finally {
      if (readVersion === readVersionRef.current) setLoading(false);
    }
  }, []);

  const selectUrl = useCallback(async (url: string) => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    const readVersion = ++readVersionRef.current;
    setError('');
    setLoading(true);
    try {
      const file = await fetchSubtitleFile(url, controller.signal);
      if (readVersion !== readVersionRef.current) return;
      await selectFile(file);
    } catch (selectionError) {
      if (readVersion !== readVersionRef.current) return;
      setError(selectionError instanceof Error ? selectionError.message : 'The subtitle URL could not be read.');
    } finally {
      if (readVersion === readVersionRef.current) {
        requestRef.current = null;
        setLoading(false);
      }
    }
  }, [selectFile]);

  const setEnabled = useCallback((value: boolean) => {
    enabledRef.current = value;
    display.setEnabled(value);
    if (textTrackRef.current) textTrackRef.current.mode = value ? 'showing' : 'disabled';
  }, [display.setEnabled]);

  const setTextTrack = useCallback((track: TextTrack) => {
    textTrackRef.current = track;
    track.mode = enabledRef.current ? 'showing' : 'disabled';
  }, []);

  return {
    trackUrl,
    fileName,
    loading,
    error,
    enabled,
    fontSize,
    appearance,
    selectFile,
    selectUrl,
    clear,
    setEnabled,
    setFontSize,
    setAppearance,
    setTextTrack,
  };
}
