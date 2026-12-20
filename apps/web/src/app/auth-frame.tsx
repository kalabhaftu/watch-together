import type { ReactNode } from 'react';
import { PresenceHeartbeat } from './presence-heartbeat';
import { WebAppShell } from './web-app-shell';

type AuthFrameProps = {
  compact?: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  presence?: boolean;
  roomId?: string;
};

export function AuthFrame({ compact, title, description, children, footer, presence = false, roomId }: AuthFrameProps) {
  return (
    <WebAppShell>
      <main className={compact ? 'shell auth-shell is-compact' : 'shell auth-shell'}>
        {presence ? <PresenceHeartbeat roomId={roomId} /> : null}
        <section className="auth-layout" aria-labelledby="auth-title">
          <div className="auth-intro">
            <h1 id="auth-title">{title}</h1>
            {description && <p className="auth-description">{description}</p>}
          </div>
          <div className="auth-card">{children}</div>
          {footer ? <div className="auth-footer">{footer}</div> : null}
        </section>
      </main>
    </WebAppShell>
  );
}
