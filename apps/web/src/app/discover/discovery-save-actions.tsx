import { tmdbCatalogUrl, type DiscoveryDetail } from '../../../../../packages/contracts/discovery';
import { DiscoveryPersonalSave } from './discovery-personal-save';
import { DiscoveryRoomSave } from './discovery-room-save';

export function DiscoverySaveActions({ media }: { media: DiscoveryDetail }) {
  const catalogUrl = tmdbCatalogUrl(media.mediaType, media.id);
  return (
    <section className="discovery-save" aria-labelledby="discovery-save-title">
      <div>
        <h3 id="discovery-save-title">Save to a watchlist</h3>
        <p>Watchlists save title details. Add a video link in a room to play it.</p>
      </div>
      <div className="discovery-save-buttons">
        <DiscoveryPersonalSave catalogUrl={catalogUrl} title={media.title} />
        <DiscoveryRoomSave catalogUrl={catalogUrl} title={media.title} />
      </div>
      <p className="discovery-save-catalog-label">
        <a href={catalogUrl} target="_blank" rel="noopener noreferrer">
          Open on TMDB
        </a>
      </p>
    </section>
  );
}
