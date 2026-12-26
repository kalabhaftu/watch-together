'use client';

import { useState } from 'react';

export function PlaybackCatchUpControl({ unavailableReason, onCatchUp }: {
  unavailableReason: string | null;
  onCatchUp(): boolean;
}) {
  const [feedback, setFeedback] = useState('');
  return (
    <div>
      <button className="text-button" type="button" disabled={unavailableReason !== null}
        title={unavailableReason ?? 'Seek this device to the room position'}
        onClick={() => setFeedback(onCatchUp()
          ? 'Catch-up requested on this device.'
          : 'Catch-up is unavailable right now. Check the player and try again.')}>
        Catch up on this device
      </button>
      {unavailableReason && <small>{unavailableReason}</small>}
      {feedback && <p role="status">{feedback}</p>}
    </div>
  );
}
