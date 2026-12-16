import { HomeOnlineFriendsPreview } from './friends/home-online-friends-preview';
import { HomeHero } from './home-hero';
import { WebAppShell } from './web-app-shell';
import { HomeServiceHealth } from './home-service-health';
import { HomeRecentHistory } from './watch-history/home-recent-history';

export default function HomePage() {
  return (
    <WebAppShell variant="home">
      <main className="shell">
        <div className="home-grid">
          <HomeHero />
          <HomeServiceHealth />
        </div>

        <HomeRecentHistory />
        <HomeOnlineFriendsPreview />

        <footer className="footer">
          <span>Watch together, at your own pace.</span>
          <span>Made for closer hangouts and slower connections.</span>
        </footer>
      </main>
    </WebAppShell>
  );
}
