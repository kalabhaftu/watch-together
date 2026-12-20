'use client';

import Link from 'next/link';
import { useState } from 'react';
import { addPersonalWatchlistItem, PersonalWatchlistError } from '../personal-watchlist-client';
import { catalogWatchlistTitle } from '../../../../../packages/contracts/discovery';

export function DiscoveryPersonalSave({ catalogUrl, title }: { catalogUrl: string; title: string }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [needsSignIn, setNeedsSignIn] = useState(false);

  async function save() {
    if (saving) return;
    setSaving(true);
    setError('');
    setMessage('');
    setNeedsSignIn(false);
    try {
      await addPersonalWatchlistItem(catalogUrl, catalogWatchlistTitle(title));
      setMessage('Saved the TMDB catalog link to your personal watchlist. It contains metadata only and is not playable.');
    } catch (cause) {
      setError(cause instanceof PersonalWatchlistError ? cause.message : 'Could not save this catalog link. Try again.');
      setNeedsSignIn(cause instanceof PersonalWatchlistError && cause.status === 401);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="discovery-save-target">
      <button className="button-secondary" type="button" onClick={() => void save()} disabled={saving}>
        {saving ? 'Saving…' : 'Save to personal watchlist'}
      </button>
      {needsSignIn ? <p className="discovery-save-note">Sign in to save to your personal watchlist. <Link href={`/login?next=${encodeURIComponent('/discover')}`}>Sign in</Link></p> : null}
      {error ? <p className="discovery-feedback is-error" role="alert">{error}</p> : null}
      {message ? <p className="discovery-feedback" role="status" aria-live="polite">{message}</p> : null}
    </div>
  );
}
