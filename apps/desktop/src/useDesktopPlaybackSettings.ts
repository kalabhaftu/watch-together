import { useCallback, useEffect, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { readAccountSettings, type DataSaverMode, type YouTubeControlsMode } from '../../../packages/contracts/account-settings';

type PlaybackSettingsState = {
  apiOrigin: string;
  userId: string;
};

function errorMessage(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'The account settings service could not complete the request. Try again.';
}

export function useDesktopPlaybackSettings({ apiOrigin, userId }: PlaybackSettingsState) {
  const [dataSaverMode, setDataSaverMode] = useState<DataSaverMode>('auto');
  const [youtubeControlsMode, setYoutubeControlsMode] = useState<YouTubeControlsMode>('watch');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadVersion, setReloadVersion] = useState(0);
  const generation = useRef(0);

  useEffect(() => {
    const currentGeneration = ++generation.current;
    setDataSaverMode('auto');
    setYoutubeControlsMode('watch');
    setLoading(true);
    setSaving(false);
    setError('');
    setNotice('');
    void invoke<unknown>('desktop_get_settings')
      .then((result) => {
        const settings = readAccountSettings(result);
        if (!settings) throw new Error('The account service returned unexpected playback settings.');
        if (generation.current === currentGeneration) {
          setDataSaverMode(settings.dataSaverMode);
          setYoutubeControlsMode(settings.youtubeControlsMode);
        }
      })
      .catch((cause: unknown) => {
        if (generation.current === currentGeneration) setError(errorMessage(cause));
      })
      .finally(() => {
        if (generation.current === currentGeneration) setLoading(false);
      });
    return () => { generation.current += 1; };
  }, [apiOrigin, userId, reloadVersion]);

  const updateMode = useCallback(async (mode: DataSaverMode) => {
    if (loading || saving || mode === dataSaverMode) return;
    const currentGeneration = generation.current;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const result = await invoke<unknown>('desktop_update_data_saver_mode', { dataSaverMode: mode });
      const settings = readAccountSettings(result);
      if (!settings) throw new Error('The account service returned unexpected playback settings.');
      if (generation.current !== currentGeneration) return;
      setDataSaverMode(settings.dataSaverMode);
      setNotice('Shared account preference updated.');
    } catch (cause) {
      if (generation.current === currentGeneration) setError(errorMessage(cause));
    } finally {
      if (generation.current === currentGeneration) setSaving(false);
    }
  }, [dataSaverMode, loading, saving]);

  const updateYouTubeMode = useCallback(async (mode: YouTubeControlsMode) => {
    if (loading || saving || mode === youtubeControlsMode) return;
    const currentGeneration = generation.current;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const settings = readAccountSettings(await invoke<unknown>('desktop_update_youtube_controls_mode', { youtubeControlsMode: mode }));
      if (!settings) throw new Error('The account service returned unexpected playback settings.');
      if (generation.current !== currentGeneration) return;
      setYoutubeControlsMode(settings.youtubeControlsMode);
      setNotice('Shared account preference updated.');
    } catch (cause) {
      if (generation.current === currentGeneration) setError(errorMessage(cause));
    } finally {
      if (generation.current === currentGeneration) setSaving(false);
    }
  }, [loading, saving, youtubeControlsMode]);

  return {
    dataSaverMode,
    youtubeControlsMode,
    updateYouTubeMode,
    loading,
    saving,
    error,
    notice,
    updateMode,
    reload: () => setReloadVersion((value) => value + 1),
  };
}

export type DesktopPlaybackSettingsState = ReturnType<typeof useDesktopPlaybackSettings>;
