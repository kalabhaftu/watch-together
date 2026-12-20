'use client';

import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import { PlusSignIcon, Link01Icon } from '@hugeicons/core-free-icons';
import { useViewer } from './viewer';

export function HomeHero() {
  const viewer = useViewer();

  return (
    <header className={viewer ? 'home-heading' : 'home-stage'} aria-labelledby="home-title">
      <div>
        <h1 id="home-title">{viewer ? 'Home' : 'Watch together'}</h1>
        {!viewer && <p>Start a private room for synced video and live chat.</p>}
      </div>
      <div className="home-actions">
        <Link className="button-primary" href="/rooms?create=1">
          <HugeiconsIcon icon={PlusSignIcon} size={18} aria-hidden />
          Create room
        </Link>
        <Link className="button-secondary" href="/join">
          <HugeiconsIcon icon={Link01Icon} size={18} aria-hidden />
          Join room
        </Link>
      </div>
    </header>
  );
}
