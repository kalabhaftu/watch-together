import type { Metadata } from 'next';
import Link from 'next/link';
import { HelpTopics } from './help-topics';
import { PwaInstallHelp } from '../pwa/install-help';

export const metadata: Metadata = {
  title: 'Help and FAQ — Watch',
  description: 'Guidance for Watch guest access, invitations, room playback, permissions, and availability.',
};

export default function HelpPage() {
  return (
    <main className="legal-page">
      <header className="legal-page-header">
        <Link className="legal-brand" href="/">Watch</Link>
        <Link href="/connection">Connection status</Link>
      </header>
      <article>
        <h1>Help and FAQ</h1>
        <p>Find guidance for joining a room, watching together, and managing room access.</p>
        <nav aria-label="Help topics">
          <ul>
            <li><a href="#guest-access">Guest access</a></li>
            <li><a href="#invitations">Invitations</a></li>
            <li><a href="#playback">Playback</a></li>
            <li><a href="#permissions">Room permissions</a></li>
            <li><a href="#availability">Feature availability</a></li>
            <li><a href="#install">Install Watch</a></li>
          </ul>
        </nav>
        <HelpTopics />
        <PwaInstallHelp />
        <p className="legal-back-link"><Link href="/">Back to Watch</Link></p>
      </article>
    </main>
  );
}
