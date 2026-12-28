'use client';

import { useCallback, useEffect, useState, type RefObject } from 'react';

export function usePictureInPicture(videoRef: RefObject<HTMLVideoElement | null>, enabled: boolean) {
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(''), 8_000);
    return () => window.clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    const video = videoRef.current;
    const available = Boolean(
      enabled && video && document.pictureInPictureEnabled &&
      typeof video.requestPictureInPicture === 'function',
    );
    setSupported(available);
    setActive(Boolean(video && document.pictureInPictureElement === video));
    setError('');
    if (!video) return;

    const onEnter = () => setActive(true);
    const onLeave = () => setActive(false);
    video.addEventListener('enterpictureinpicture', onEnter);
    video.addEventListener('leavepictureinpicture', onLeave);
    return () => {
      video.removeEventListener('enterpictureinpicture', onEnter);
      video.removeEventListener('leavepictureinpicture', onLeave);
    };
  }, [enabled, videoRef]);

  const toggle = useCallback(async () => {
    const video = videoRef.current;
    if (!enabled || !video || !document.pictureInPictureEnabled || typeof video.requestPictureInPicture !== 'function') return;
    setError('');
    try {
      if (document.pictureInPictureElement === video) await document.exitPictureInPicture();
      else await video.requestPictureInPicture();
    } catch {
      setError('Picture-in-picture could not start in this browser.');
    }
  }, [enabled, videoRef]);

  return { supported, active, error, toggle };
}
