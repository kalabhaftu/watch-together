import Link from 'next/link';
import { HugeiconsIcon } from '@hugeicons/react';
import { ArrowRight01Icon, CompassIcon, FolderVideoIcon, UserGroupIcon } from '@hugeicons/core-free-icons';
import { HomeRooms } from '../rooms/home-rooms';
import { HomeHero } from '../home-hero';
import { HomeServiceHealth } from '../home-service-health';
import { HomeOnlineFriendsPreview } from '../friends/home-online-friends-preview';
import { HomeRecentHistory } from '../watch-history/home-recent-history';
import { WebAppShell } from '../web-app-shell';
import { ProductTour } from '../tours/product-tour';

const shortcuts = [
  ['/discover', CompassIcon, 'Discover', 'Browse movies and TV'],
  ['/media-library', FolderVideoIcon, 'Media library', 'Upload and play videos'],
  ['/friends', UserGroupIcon, 'Friends', 'Find people by username'],
] as const;

export default function HomePage() {
  return (
    <WebAppShell>
      <main className="shell home">
        <ProductTour kind="home" />
        <HomeServiceHealth />
        <HomeHero />
        <HomeRooms />
        <HomeRecentHistory />
        <HomeOnlineFriendsPreview />
        <section aria-labelledby="shortcuts">
          <h2 id="shortcuts">Quick access</h2>
          <div className="home-shortcuts">
            {shortcuts.map(([href, icon, label, detail]) => (
              <Link key={href} href={href}>
                <HugeiconsIcon icon={icon} size={24} aria-hidden />
                <div>
                  <strong>{label}</strong>
                  <small>{detail}</small>
                </div>
                <HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden />
              </Link>
            ))}
          </div>
        </section>
      </main>
    </WebAppShell>
  );
}
