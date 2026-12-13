import type { ReactNode } from 'react';
import { PresenceHeartbeat } from './presence-heartbeat';
import { WebAppShell } from './web-app-shell';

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
    <WebAppShell>
      <main className="shell auth-shell">
        {presence ? <PresenceHeartbeat roomId={roomId} /> : null}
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
    </WebAppShell>
  );
}
