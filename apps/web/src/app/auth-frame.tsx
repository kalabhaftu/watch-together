import type { ReactNode } from 'react';
import Link from 'next/link';
import { PresenceHeartbeat } from './presence-heartbeat';
import { NotificationNavLink } from './notifications/notification-nav-link';

type AuthFrameProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
  presence?: boolean;
  roomId?: string;
};

export function AuthFrame({ eyebrow, title, description, children, footer, presence = false, roomId }: AuthFrameProps) {
  return (
    <main className="shell auth-shell">
      {presence ? <PresenceHeartbeat roomId={roomId} /> : null}
      <header className="topbar">
        <a className="brand" href="/" aria-label="Watch home">
          <img src="/mark.svg" width="36" height="36" alt="" />
          <span>watch</span>
        </a>
        <nav className="app-nav" aria-label="Main navigation">
          <Link href="/discover">Discover</Link>
          <Link href="/rooms">Rooms</Link>
          <Link href="/watchlist">Watchlist</Link>
          <Link href="/watch-history">History</Link>
          <Link href="/friends">Friends</Link>
          <Link href="/messages">Messages</Link>
          <NotificationNavLink />
          <Link href="/account">Account</Link>
          <Link className="auth-home-link" href="/">Home</Link>
        </nav>
      </header>
      <section className="auth-layout" aria-labelledby="auth-title">
        <div className="auth-intro">
          <p className="eyebrow"><span className="eyebrow-line" />{eyebrow}</p>
          <h1 id="auth-title">{title}</h1>
          <p className="auth-description">{description}</p>
        </div>
        <div className="auth-card">{children}</div>
        {footer ? <div className="auth-footer">{footer}</div> : null}
      </section>
    </main>
  );
}
