import type { ReactNode } from 'react';

type AuthFrameProps = {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
  footer?: ReactNode;
};

export function AuthFrame({ eyebrow, title, description, children, footer }: AuthFrameProps) {
  return (
    <main className="shell auth-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Watch home">
          <img src="/mark.svg" width="36" height="36" alt="" />
          <span>watch</span>
        </a>
        <a className="auth-home-link" href="/">Back to home</a>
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
