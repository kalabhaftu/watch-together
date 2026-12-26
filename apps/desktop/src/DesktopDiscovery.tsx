import type { RoomDetail } from './desktop-contracts';
import { DesktopDiscoveryControls } from './DesktopDiscoveryControls';
import { DesktopDiscoveryDetail } from './DesktopDiscoveryDetail';
import { DesktopDiscoveryResults } from './DesktopDiscoveryResults';
import { DesktopDiscoveryGenreBrowser } from './DesktopDiscoveryGenreBrowser';
import { useDesktopDiscovery } from './useDesktopDiscovery';

type DesktopDiscoveryProps = {
  selectedRoom: RoomDetail | null;
  onOpenRooms(): void;
  onCreateRoom(name: string): void;
};

export function DesktopDiscovery({ selectedRoom, onOpenRooms, onCreateRoom }: DesktopDiscoveryProps) {
  const discovery = useDesktopDiscovery();

  return (
    <div className="desktop-discovery">
      <DesktopDiscoveryControls
        draft={discovery.draft}
        filter={discovery.filter}
        mode={discovery.mode}
        window={discovery.window}
        listState={discovery.listState}
        onDraftChange={discovery.setDraft}
        onFilterChange={discovery.setFilter}
        onSubmitSearch={discovery.submitSearch}
        onOpenTrending={discovery.openTrending}
        onRefresh={discovery.refresh}
      />
      <DesktopDiscoveryGenreBrowser onBrowse={discovery.openGenre} />
      <div className="desktop-discovery-workspace">
        <DesktopDiscoveryResults
          mode={discovery.mode}
          window={discovery.window}
          query={discovery.query}
          listState={discovery.listState}
          listError={discovery.listError}
          listNeedsSignIn={discovery.listNeedsSignIn}
          items={discovery.items}
          selected={discovery.selected}
          page={discovery.page}
          totalPages={discovery.totalPages}
          onSelect={discovery.select}
          onSetPage={discovery.setPage}
          onRetry={discovery.refresh}
        />
        <DesktopDiscoveryDetail
          selected={discovery.selected}
          detail={discovery.detail}
          state={discovery.detailState}
          error={discovery.detailError}
          selectedRoom={selectedRoom}
          onRetry={discovery.retryDetails}
          onBack={discovery.back}
          onOpenRooms={onOpenRooms}
          onCreateRoom={onCreateRoom}
        />
      </div>
      <footer className="desktop-discovery-attribution">
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <img src="https://www.themoviedb.org/assets/2/v4/logos/stacked-green.svg" width="90" height="35" alt="TMDB" loading="lazy" />
      </footer>
    </div>
  );
}
