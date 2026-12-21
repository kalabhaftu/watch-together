import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import { PlusSignIcon, Link01Icon } from '@hugeicons/core-free-icons';

export function HomeHero() {
  return (
    <header className="home-heading" aria-labelledby="home-title">
      <div>
        <h1 id="home-title">Home</h1>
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
