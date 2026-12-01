import { useCallback, useEffect, useRef, useState } from 'react';

export function useDesktopCinemaMode() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const syncFullscreenState = () => {
      setIsFullscreen(document.fullscreenElement === stageRef.current);
      setError('');
    };
    document.addEventListener('fullscreenchange', syncFullscreenState);
    return () => document.removeEventListener('fullscreenchange', syncFullscreenState);
  }, []);

  const toggleCinemaMode = useCallback(async () => {
    const stage = stageRef.current;
    if (!stage) {
      setError('Cinema mode is unavailable until the playback stage is ready.');
      return;
    }

    setError('');
    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen();
      } else if (typeof stage.requestFullscreen === 'function') {
        await stage.requestFullscreen();
      } else {
        setError('Fullscreen mode is unavailable in this browser.');
      }
    } catch {
      setError('Fullscreen mode could not start. Check your app permissions and try again.');
    }
  }, []);

  return { stageRef, isFullscreen, error, toggleCinemaMode };
}
