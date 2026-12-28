// Check only the public offline document. Never store or request account data here.
(() => {
  const status = document.getElementById('connection-status');
  const retry = document.getElementById('retry-connection');
  const cooldownKey = 'watch:offline-reload-at';
  const cooldownMs = 60_000;
  let timer = null;
  let probe = null;
  let delay = 2_000;
  let stopped = false;

  function reload() {
    stopped = true;
    clearTimeout(timer);
    probe?.abort();
    if (location.pathname === '/offline.html') location.replace('/');
    else location.reload();
  }

  function schedule() {
    clearTimeout(timer);
    if (stopped || document.hidden || !navigator.onLine) return;
    timer = setTimeout(check, delay);
    delay = Math.min(delay * 2, cooldownMs);
  }

  function mayReload() {
    try {
      const previous = Number(sessionStorage.getItem(cooldownKey) || 0);
      if (Date.now() - previous < cooldownMs) return false;
      sessionStorage.setItem(cooldownKey, String(Date.now()));
      return true;
    } catch {
      // Without a per-tab cooldown, leave recovery to the retry button.
      return false;
    }
  }

  async function check() {
    if (stopped || probe || document.hidden || !navigator.onLine) return;
    const controller = new AbortController();
    probe = controller;
    const timeout = setTimeout(() => controller.abort(), 4_000);
    try {
      const response = await fetch('/offline.html', {
        method: 'HEAD', cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal,
      });
      if (!response.ok) throw new Error('Connection unavailable');
      if (stopped) return;
      if (status) status.textContent = 'Connection restored. You can retry opening this page.';
      if (mayReload()) reload();
    } catch {
      if (!stopped && status) status.textContent = 'Still unable to connect. Private pages and media remain unavailable.';
    } finally {
      clearTimeout(timeout);
      if (probe === controller) probe = null;
      if (!stopped) schedule();
    }
  }

  function onConnectionChange() {
    clearTimeout(timer);
    if (!navigator.onLine) {
      probe?.abort();
      if (status) status.textContent = 'You are offline. Private pages and media are not stored for offline use.';
      return;
    }
    delay = 2_000;
    void check();
  }

  retry?.addEventListener('click', reload);
  window.addEventListener('online', onConnectionChange);
  window.addEventListener('offline', onConnectionChange);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(timer);
      probe?.abort();
    } else onConnectionChange();
  });
  window.addEventListener('pagehide', () => {
    stopped = true;
    clearTimeout(timer);
    probe?.abort();
  });
  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    stopped = false;
    onConnectionChange();
  });
  if (navigator.onLine) schedule();
  else onConnectionChange();
})();
