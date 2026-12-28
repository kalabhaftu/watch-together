'use client';

import { usePwaInstall } from './install-provider';

export function PwaInstallHelp() {
  const { state, install } = usePwaInstall();
  return (
    <section id="install" aria-labelledby="install-title">
      <h2 id="install-title">Install Watch</h2>
      {state === 'installed' ? <p>Watch is installed on this device.</p> : (
        <>
          <p>Install Watch from a supported browser for a standalone window.</p>
          {state === 'available' && (
            <button type="button" className="button-primary" onClick={() => void install()}>Install Watch</button>
          )}
          <p>On iPhone or iPad, open the browser’s Share menu and choose Add to Home Screen. On desktop or Android, check the browser menu for Install app or Add to Home screen.</p>
          <p>Installation requires a secure connection or localhost. Private rooms and media still require a connection.</p>
        </>
      )}
    </section>
  );
}
