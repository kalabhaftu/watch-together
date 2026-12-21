import type { Metadata } from 'next';
import { LegalPage } from '../legal-page';

export const metadata: Metadata = {
  title: 'Privacy Notice — Watch',
  description: 'How Watch handles account, room, and third-party player information.',
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Notice">
      <p>Watch processes information needed to provide accounts, rooms, playback coordination, messaging, and social features. This notice describes the information used by the current service.</p>
      <h2>Information used by Watch</h2>
      <p>Depending on the features you use, this includes account and session details, room membership, queue and playback state, messages, social settings, and media links you submit. The service uses this information to operate the features you request and enforce access to private rooms and conversations.</p>
      <h2>When you load a YouTube video</h2>
      <p>Before embedding a selected video, Watch’s server sends its YouTube video ID and server-held YouTube Data API credential to the YouTube Data API to check whether embedding is allowed and whether the video is marked Made for Kids. The eligibility response is not saved in Watch’s product database. The credential is not shipped to your browser.</p>
      <p>When a room owner selects a YouTube video, Watch loads YouTube’s privacy-enhanced embedded player for room members. Each browser then connects to YouTube, which may receive information such as its IP address, browser details, and player activity. YouTube handles that information under the <a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">Google Privacy Policy</a>. You can unload the player from its settings after it opens or open the video on YouTube directly.</p>
      <h2>Access, retention, and account deletion</h2>
      <p>Watch retains information as needed to operate the service, preserve room and conversation history for remaining participants, and protect service integrity. Account deletion removes the account’s active identity; shared room records may remain available to other members, and room ownership is transferred before deletion where required by the service’s deletion flow.</p>
      <h2>Choices</h2>
      <p>You can control whether to load a third-party player, adjust available account privacy settings, and request account deletion from the account settings. YouTube’s privacy and cookie controls are governed by Google.</p>
    </LegalPage>
  );
}
