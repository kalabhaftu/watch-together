import { ArrowUpRight01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import type { DiscoveryDetail } from '../../../../../packages/contracts/discovery';
import { DiscoverySaveActions } from './discovery-save-actions';

function dateLabel(value: string | null): string {
  if (!value) return 'Unknown';
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(date.getTime())
    ? date.toLocaleDateString([], { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
    : 'Unknown';
}

function durationLabel(minutes: number | null): string | null {
  if (minutes === null) return null;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return hours ? `${hours} hr ${remainder} min` : `${remainder} min`;
}

export function DiscoveryDetailView({ media }: { media: DiscoveryDetail }) {
  const runtime = durationLabel(media.runtimeMinutes);
  const episodeRuntime = durationLabel(media.episodeRuntimeMinutes);

  return (
    <section className="discovery-detail" aria-labelledby="discovery-detail-title">
      {media.backdropUrl ? (
        <img
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
          className="discovery-detail-backdrop"
          src={media.backdropUrl}
          alt=""
          loading="lazy"
        />
      ) : null}
      <div className="discovery-detail-content">
        <div className="discovery-detail-heading">
          {media.posterUrl ? (
            <img
              onError={(event) => {
                event.currentTarget.hidden = true;
              }}
              className="discovery-detail-poster"
              src={media.posterUrl}
              alt={`${media.title} poster`}
              loading="lazy"
            />
          ) : null}
          <div>
            <p className="eyebrow">{media.mediaType === 'movie' ? 'Movie details' : 'TV details'}</p>
            <h2 id="discovery-detail-title">{media.title}</h2>
            <p className="discovery-detail-meta">
              {media.mediaType === 'movie' ? 'Released' : 'First aired'} {dateLabel(media.releaseDate)}
              {media.rating !== null
                ? ` · ★ ${media.rating.toFixed(1)} (${media.voteCount.toLocaleString()} votes)`
                : ''}
            </p>
            <p className="discovery-detail-stats">
              {runtime ? <span>{runtime}</span> : null}
              {media.seasons !== null ? (
                <span>
                  {media.seasons} {media.seasons === 1 ? 'season' : 'seasons'}
                </span>
              ) : null}
              {episodeRuntime ? <span>{episodeRuntime} per episode</span> : null}
            </p>
          </div>
        </div>
        <p className="discovery-detail-overview">{media.overview || 'No description is available.'}</p>

        {media.genres.length ? (
          <section className="discovery-detail-section" aria-labelledby="discovery-genres-title">
            <h3 id="discovery-genres-title">Genres</h3>
            <ul className="discovery-genre-list">
              {media.genres.map((genre) => (
                <li key={genre.id}>{genre.name}</li>
              ))}
            </ul>
          </section>
        ) : null}

        {media.cast.length ? (
          <section className="discovery-detail-section" aria-labelledby="discovery-cast-title">
            <h3 id="discovery-cast-title">Cast</h3>
            <ul className="discovery-cast-list" tabIndex={0} aria-labelledby="discovery-cast-title">
              {media.cast.map((member) => (
                <li key={member.id}>
                  {member.profileUrl ? (
                    <img src={member.profileUrl} alt="" loading="lazy" />
                  ) : (
                    <span className="discovery-cast-fallback" aria-hidden="true">
                      {member.name.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span>
                    <strong>{member.name}</strong>
                    {member.character ? <small>{member.character}</small> : null}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {media.trailer ? (
          <a
            className="discovery-trailer-link"
            href={`https://www.youtube.com/watch?v=${encodeURIComponent(media.trailer.key)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            Watch trailer on YouTube <HugeiconsIcon icon={ArrowUpRight01Icon} size={16} aria-hidden />
          </a>
        ) : (
          <p className="discovery-no-trailer">No official trailer available.</p>
        )}

        <DiscoverySaveActions media={media} />
        <p className="discovery-nonplayable-note">TMDB lists titles without streaming them.</p>
      </div>
    </section>
  );
}
