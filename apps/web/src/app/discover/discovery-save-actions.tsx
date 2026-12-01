import { tmdbCatalogUrl } from './catalog-link';
import type { DiscoveryDetail } from './discovery-contract';
import { DiscoveryPersonalSave } from './discovery-personal-save';
import { DiscoveryRoomSave } from './discovery-room-save';

export function DiscoverySaveActions({ media }: { media: DiscoveryDetail }) {
  const catalogUrl = tmdbCatalogUrl(media.mediaType, media.id);
  return (
    <section className="discovery-save" aria-labelledby="discovery-save-title">
      <div>
        <h3 id="discovery-save-title">Save this catalog link</h3>
        <p>Watchlists store a TMDB metadata page. It is not a media source and will never be loaded or queued for playback.</p>
      </div>
      <div className="discovery-save-buttons">
        <DiscoveryPersonalSave catalogUrl={catalogUrl} title={media.title} />
        <DiscoveryRoomSave catalogUrl={catalogUrl} title={media.title} />
      </div>
      <p className="discovery-save-catalog-label">Catalog link: <a href={catalogUrl} target="_blank" rel="noopener noreferrer">themoviedb.org/{media.mediaType}/{media.id}</a> · metadata only</p>
    </section>
  );
}
