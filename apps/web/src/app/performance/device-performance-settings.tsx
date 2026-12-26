'use client';

import { setDeviceLowMemoryMode, useDeviceLowMemoryMode } from './device-performance-preferences';

export function DevicePerformanceSettings() {
  const enabled = useDeviceLowMemoryMode();
  return (
    <section aria-labelledby="device-performance-title">
      <h2 id="device-performance-title">Device performance</h2>
      <label className="field-label">
        <input type="checkbox" checked={enabled} onChange={(event) => setDeviceLowMemoryMode(event.currentTarget.checked)} />
        {' '}Low-memory mode
      </label>
      <p className="fine-print">Reduces off-screen chat rendering and defers catalog artwork on this device.</p>
    </section>
  );
}
