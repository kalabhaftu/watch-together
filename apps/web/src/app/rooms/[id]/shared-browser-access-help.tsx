import styles from './shared-browser-panel.module.css';

export function SharedBrowserAccessHelp() {
  return (
    <details className={styles.settings}>
      <summary>Website access</summary>
      <p className={styles.help}>
        Public HTTP and HTTPS sites use the standard ports. Private addresses, browser settings and local files
        are restricted. Extensions, site policies and network failures can also affect access.
      </p>
    </details>
  );
}
