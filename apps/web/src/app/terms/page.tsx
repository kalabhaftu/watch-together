import type { Metadata } from 'next';
import { LegalPage } from '../legal-page';

export const metadata: Metadata = {
  title: 'Terms of Use — Watch',
  description: 'Terms for using Watch rooms, social features, and linked media players.',
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms of Use">
      <p>Watch provides tools for creating private rooms, coordinating playback, and socializing with other members. Use the service respectfully and only for lawful purposes.</p>
      <h2>Rooms and shared content</h2>
      <p>Room hosts and members are responsible for the links, messages, and other material they share. You must have permission to access and share that material. Room access does not grant rights to third-party content.</p>
      <h2>Shared browser access</h2>
      <p>The shared browser supports public HTTP and HTTPS sites on standard ports. Private addresses, browser settings and local files are restricted. Extensions, site policies and network failures can affect access. The room owner can assign browser control to a member.</p>
      <h2>Third-party media</h2>
      <p>Watch does not host or supply YouTube videos. When you choose to load a YouTube video, it is provided by YouTube’s official embedded player and is also subject to the <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">YouTube Terms of Service</a>. Video availability, advertisements, and player features are controlled by YouTube and the video owner. Do not use Watch to download, extract, or bypass restrictions on media.</p>
      <h2>Metadata attribution</h2>
      <p>This product uses the <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">TMDB API</a> but is not endorsed or certified by TMDB.</p>
      <p>
        <a href="https://www.themoviedb.org" target="_blank" rel="noopener noreferrer">
          <img src="https://www.themoviedb.org/assets/2/v4/logos/stacked-green.svg" width={90} alt="The Movie Database (TMDB)" />
        </a>
      </p>
      <h2>Service availability</h2>
      <p>Third-party media and Watch features may change or become unavailable. We may update these terms as the service evolves.</p>
    </LegalPage>
  );
}
