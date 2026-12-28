import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getDesktopLaunchBehavior, setDesktopLaunchBehavior, type DesktopLaunchBehavior,
} from './desktop-launch-behavior';

export function DesktopLaunchBehaviorSettings() {
  const [behavior, setBehavior] = useState<DesktopLaunchBehavior | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const generation = useRef(0);

  const load = useCallback(async () => {
    const request = ++generation.current;
    setError('');
    try {
      const value = await getDesktopLaunchBehavior();
      if (request === generation.current) setBehavior(value);
    } catch {
      if (request === generation.current) setError('The launch setting could not be loaded.');
    }
  }, []);

  useEffect(() => {
    void load();
    return () => { generation.current += 1; };
  }, [load]);

  const save = async (value: DesktopLaunchBehavior) => {
    if (saving || value === behavior) return;
    const request = ++generation.current;
    setSaving(true);
    setError('');
    setMessage('');
    try {
      const saved = await setDesktopLaunchBehavior(value);
      if (request === generation.current) {
        setBehavior(saved);
        setMessage('Saved. This setting applies the next time Watch starts.');
      }
    } catch {
      if (request === generation.current) setError('The launch setting could not be saved. Try again.');
    } finally {
      if (request === generation.current) setSaving(false);
    }
  };

  return (
    <section className="desktop-notification-card" aria-labelledby="desktop-launch-behavior-title">
      <h2 id="desktop-launch-behavior-title">Launch behavior</h2>
      <p>Choose how Watch opens when you start it. You can always reopen it from the system tray.</p>
      {behavior !== null ? (
        <fieldset disabled={saving}>
          <legend>Open Watch</legend>
          {(['visible', 'tray'] as const).map((option) => (
            <label key={option}>
              <input
                type="radio"
                name="desktop-launch-behavior"
                value={option}
                checked={behavior === option}
                onChange={() => void save(option)}
              />
              {option === 'visible' ? 'Show the main window' : 'Start in the system tray'}
            </label>
          ))}
        </fieldset>
      ) : error ? (
        <>
          <button type="button" disabled={saving} onClick={() => void load()}>Retry loading launch setting</button>
          <button type="button" disabled={saving} onClick={() => void save('visible')}>Reset to show window</button>
        </>
      ) : <p role="status">Loading launch setting…</p>}
      {saving && <p role="status">Saving launch setting…</p>}
      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
