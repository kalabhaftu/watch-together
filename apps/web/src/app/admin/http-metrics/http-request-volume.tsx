import type { AdminHttpMetrics } from '../../../../../../packages/contracts/admin-http-metrics';
import styles from './admin-http-metrics.module.css';

export function HttpRequestVolume({ series }: { series: AdminHttpMetrics['series'] }) {
  const maximum = Math.max(1, ...series.map(row => row.requests));
  return <figure className={styles.volume}>
    <figcaption>Requests per minute</figcaption>
    <div className={styles.bars} aria-hidden="true">
      {series.map(row => <div className={styles.barColumn} key={row.startAt}>
        <span>{row.requests.toLocaleString()}</span>
        <div className={styles.barTrack}><div className={styles.bar} style={{ height: `${row.requests / maximum * 100}%` }} /></div>
        <small>{new Date(row.startAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
      </div>)}
    </div>
  </figure>;
}
