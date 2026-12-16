import Link from 'next/link';

export function HomeHero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <p className="eyebrow"><span className="eyebrow-line" />A place for movie night</p>
      <h1 id="hero-title">Good stories<br />bring us <span>together.</span></h1>
      <p className="intro">
        Bring your people together in a private room for shared playback, chat, and a slower movie night.
      </p>
      <p className="build-note">
        Room chat and shared playback are in the web app source. Database-backed and browser behavior are still being verified.
      </p>
      <nav className="home-actions" aria-label="Get started">
        <Link className="button-primary" href="/rooms">Create a room</Link>
        <Link className="button-secondary" href="/join">Join with an invitation</Link>
      </nav>
      <div className="platform-note" aria-label="Development order">
        <span className="platform-current">Web first</span>
        <span className="platform-separator" aria-hidden="true" />
        <span>Desktop and Android follow</span>
      </div>
    </section>
  );
}
