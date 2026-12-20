import { tmdbCatalogUrl, type DiscoveryDetail } from '../../../../../packages/contracts/discovery';
import { DiscoveryPersonalSave } from './discovery-personal-save';
import { DiscoveryRoomSave } from './discovery-room-save';

export function DiscoverySaveActions({ media }: { media: DiscoveryDetail }) {
  const catalogUrl = tmdbCatalogUrl(media.mediaType, media.id);
  return (
    <section className="discovery-save" aria-labelledby="discovery-save-title">
      <div>
        <h3 id="discovery-save-title">Save to a watchlist</h3>
        <p>This saves a TMDB link. You can’t play it or add it to a queue.</p>
      </div>
      <div className="discovery-save-buttons">
        <DiscoveryPersonalSave catalogUrl={catalogUrl} title={media.title} />
        <DiscoveryRoomSave catalogUrl={catalogUrl} title={media.title} />
      </div>
      <p className="discovery-save-catalog-label">
        Catalog link:{' '}
        <a href={catalogUrl} target="_blank" rel="noopener noreferrer">
          themoviedb.org/{media.mediaType}/{media.id}
        </a>{' '}
        · metadata only
      </p>
    </section>
  );
}
