/** Observe local WebRTC video progress without treating background throttling as a stall. */
export function watchMediaProgress(video, getTransport, onStatus) {
  let playing = false;
  let failed = false;
  let timedOut = false;
  let waitingSince = performance.now();
  let lastProgress = waitingSince;
  let lastTime = video?.currentTime ?? 0;
  let previousStatus;
  const ready = () => video && !video.paused && video.readyState >= 2 && video.videoWidth > 0;
  const notify = () => {
    const now = performance.now();
    let status;
    if (failed) status = 'failed';
    else if (getTransport() !== 'connected') {
      playing = false;
      timedOut = false;
      status = now - waitingSince >= 30_000 ? 'failed' : 'waiting';
    } else if (playing && ready()) {
      timedOut = false;
      status = 'playing';
    } else {
      status = timedOut || now - waitingSince >= 12_000 ? 'stalled' : 'waiting';
    }
    if (status !== previousStatus) {
      previousStatus = status;
      onStatus(status);
    }
  };
  const progress = () => {
    const current = video?.currentTime ?? lastTime;
    if (current > lastTime) {
      lastProgress = performance.now();
      if (getTransport() === 'connected' && ready()) {
        failed = false;
        playing = true;
      }
    }
    lastTime = current;
    notify();
  };
  const onPlaying = () => {
    playing = true;
    if (getTransport() === 'connected') failed = false;
    lastProgress = performance.now();
    lastTime = video?.currentTime ?? lastTime;
    notify();
  };
  const onWaiting = () => {
    if (playing) waitingSince = performance.now();
    playing = false;
    notify();
  };
  const reset = () => {
    waitingSince = lastProgress = performance.now();
    lastTime = video?.currentTime ?? lastTime;
  };
  const watchdog = setInterval(() => {
    if (document.hidden || getTransport() !== 'connected' || !video || video.paused) {
      if (document.hidden) reset();
    } else if (video.currentTime > lastTime) progress();
    else if (playing && performance.now() - lastProgress >= 12_000) {
      playing = false;
      timedOut = true;
    }
    notify();
  }, 3_000);
  video?.addEventListener('playing', onPlaying);
  video?.addEventListener('timeupdate', progress);
  for (const event of ['waiting', 'stalled', 'pause', 'emptied']) video?.addEventListener(event, onWaiting);
  video?.addEventListener('resize', notify);
  document.addEventListener('visibilitychange', reset);
  notify();
  return {
    transportChanged() { reset(); notify(); },
    transportFailed() { failed = true; notify(); },
    dispose() {
      clearInterval(watchdog);
      video?.removeEventListener('playing', onPlaying);
      video?.removeEventListener('timeupdate', progress);
      for (const event of ['waiting', 'stalled', 'pause', 'emptied']) video?.removeEventListener(event, onWaiting);
      video?.removeEventListener('resize', notify);
      document.removeEventListener('visibilitychange', reset);
    },
  };
}
