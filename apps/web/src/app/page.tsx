import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowRight01Icon, Link01Icon, Message01Icon, PlayCircleIcon, Video01Icon } from '@hugeicons/core-free-icons';
import { HugeiconsIcon } from '@hugeicons/react';
import styles from './landing.module.css';
import { GuestEntry } from './login/guest-entry';

export const metadata: Metadata = {
  title: 'Watch — Movie night, wherever you are',
  description: 'Watch in a private room with synced playback, chat, calls, and screen sharing.',
};

const features = [
  {
    icon: PlayCircleIcon,
    title: 'Play in sync',
    copy: 'Add a video or YouTube link. When the host pauses or skips ahead, the room follows.',
  },
  {
    icon: Message01Icon,
    title: 'Talk while you watch',
    copy: 'Chat in the room or join the call with your mic and camera.',
  },
  {
    icon: Video01Icon,
    title: 'Share your screen',
    copy: 'Choose a tab or window to share. Your browser shows what’s being shared.',
  },
];

export default async function LandingPage() {
  const cookieStore = await cookies();
  const hasSession = ['watch_session', '__Host-watch_session'].some((name) =>
    /^[A-Za-z0-9_-]{43}$/.test(cookieStore.get(name)?.value ?? ''),
  );
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link className={styles.brand} href="/" aria-label="Watch">
          <img src="/mark.svg" width={36} height={36} alt="" />
          <span>watch</span>
        </Link>
        <nav aria-label="Account">
          <Link className={styles.signIn} href={hasSession ? '/home' : '/login'}>
            {hasSession ? 'Open Watch' : 'Sign in'}
          </Link>
        </nav>
      </header>

      <main className={styles.main}>
        <section className={styles.hero} aria-labelledby="landing-title">
          <div className={styles.heroCopy}>
            <h1 id="landing-title">
              Movie night,
              <br />
              wherever you are.
            </h1>
            <p>Start a private room for synced video, live chat, and calls with the people you invite.</p>
            <div className={styles.actions}>
              {hasSession ? (
                <Link className="button-primary" href="/home">
                  Open Watch <HugeiconsIcon icon={ArrowRight01Icon} size={18} aria-hidden />
                </Link>
              ) : (
                <GuestEntry primary />
              )}
              <Link className="button-secondary" href="/join">
                <HugeiconsIcon icon={Link01Icon} size={18} aria-hidden /> Join with an invite
              </Link>
            </div>
            {!hasSession && (
              <p className={styles.alternate}>
                <Link href="/register">Create account</Link> or <Link href="/login">Sign in</Link>
              </p>
            )}
          </div>
          <div className={styles.art} aria-hidden="true">
            <div className={styles.outerFrame}>
              <div className={styles.innerFrame}>
                <img src="/mark.svg" alt="" width={128} height={128} />
              </div>
            </div>
            <div className={styles.filmMarks}>
              <span />
              <span />
              <span />
            </div>
          </div>
        </section>

        <section className={styles.features} aria-labelledby="features-title">
          <h2 id="features-title">Inside a room</h2>
          <ul>
            {features.map(({ icon, title, copy }) => (
              <li key={title}>
                <HugeiconsIcon icon={icon} size={26} aria-hidden />
                <h3>{title}</h3>
                <p>{copy}</p>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className={styles.footer}>
        <span>Watch</span>
        <nav aria-label="Legal">
          <Link href="/terms">Terms</Link>
          <Link href="/privacy">Privacy</Link>
        </nav>
      </footer>
    </div>
  );
}
