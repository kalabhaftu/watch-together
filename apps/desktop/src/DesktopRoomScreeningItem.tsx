import { useState } from 'react';
import type { Screening, ScreeningRsvp } from '../../../packages/contracts/scheduled-screenings';
import { downloadDesktopScreeningCalendar } from './desktop-screening-calendar';

export function DesktopRoomScreeningItem({ screening, owner, busy, onRespond, onCancel }: {
  screening: Screening;
  owner: boolean;
  busy: boolean;
  onRespond(id: string, response: ScreeningRsvp): Promise<boolean>;
  onCancel(id: string): Promise<boolean>;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <li>
      <h3>{screening.title}</h3>
      <time dateTime={screening.startsAt}>
        {new Date(screening.startsAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
      </time>
      <p className="field-hint">{screening.counts.going} going, {screening.counts.maybe} maybe</p>
      <label className="field-label" htmlFor={`desktop-screening-rsvp-${screening.id}`}>Your RSVP for {screening.title}</label>
      <select id={`desktop-screening-rsvp-${screening.id}`} value={screening.rsvp ?? ''} disabled={busy}
        onChange={(event) => {
          const value = event.currentTarget.value;
          if (value === 'going' || value === 'maybe' || value === 'declined') void onRespond(screening.id, value);
        }}>
        <option value="" disabled>Choose a response</option>
        <option value="going">Going</option><option value="maybe">Maybe</option><option value="declined">Not going</option>
      </select>
      <div className="room-settings-form">
        <button className="text-button" type="button" disabled={busy}
          onClick={() => downloadDesktopScreeningCalendar(screening)}>Add to calendar</button>
        {owner && (confirming ? (
          <div role="group" aria-label="Confirm screening cancellation">
            <p>Cancel this screening?</p>
            <button className="text-button" type="button" disabled={busy}
              onClick={() => void onCancel(screening.id).then((done) => { if (done) setConfirming(false); })}>Confirm cancellation</button>
            <button className="text-button" type="button" disabled={busy} onClick={() => setConfirming(false)}>Keep screening</button>
          </div>
        ) : <button className="text-button" type="button" disabled={busy} onClick={() => setConfirming(true)}>Cancel screening</button>)}
      </div>
    </li>
  );
}
