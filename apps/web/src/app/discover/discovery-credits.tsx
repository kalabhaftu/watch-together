'use client';

export function DiscoveryCredits() {
  return (
    <section className="discovery-credits" aria-labelledby="discovery-credits-title">
      <div>
        <p className="eyebrow" id="discovery-credits-title">
          Credits
        </p>
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      </div>
      <a
        href="https://www.themoviedb.org"
        target="_blank"
        rel="noopener noreferrer"
        aria-label="The Movie Database (TMDB), opens in a new tab"
      >
        <img
          src="https://www.themoviedb.org/assets/2/v4/logos/stacked-green.svg"
          width="90"
          alt="TMDB"
          loading="lazy"
          onError={(event) => {
            event.currentTarget.hidden = true;
          }}
        />
        <span>TMDB</span>
      </a>
    </section>
  );
}
