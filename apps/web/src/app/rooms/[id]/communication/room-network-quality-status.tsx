'use client';

import styles from './room-communication.module.css';
import { useBrowserNetworkEstimate } from '../../../media-playback/use-browser-network-estimate';

function effectiveTypeLabel(effectiveType: string | null): string | null {
  switch (effectiveType) {
    case 'slow-2g':
      return 'Slow 2G effective type';
    case '2g':
      return '2G effective type';
    case '3g':
      return '3G effective type';
    case '4g':
      return '4G effective type';
    default:
      return null;
  }
}

function formatEstimate(value: number, unit: 'Mbps' | 'ms RTT'): string {
  if (unit === 'Mbps') {
    const rounded = Number(value.toFixed(1));
    return rounded < 0.1 ? '<0.1 Mbps' : `~${rounded} Mbps`;
  }
  return `~${Math.round(value)} ${unit}`;
}

export function RoomNetworkQualityStatus() {
  const estimate = useBrowserNetworkEstimate();
  if (estimate.state === 'checking') {
    return <p className={styles.networkEstimate} role="status">Checking browser connection estimate…</p>;
  }
  if (!estimate.online) {
    return <p className={styles.networkEstimate} role="status">Browser reports that this device is offline.</p>;
  }
  if (estimate.state === 'unsupported') {
    return <p className={styles.networkEstimate} role="status">Connection estimate unavailable in this browser.</p>;
  }

  const details = [
    estimate.downlinkMbps === null ? null : formatEstimate(estimate.downlinkMbps, 'Mbps'),
    estimate.rttMs === null ? null : formatEstimate(estimate.rttMs, 'ms RTT'),
  ].filter((item): item is string => item !== null);
  const networkClass = effectiveTypeLabel(estimate.effectiveType);
  const summary = estimate.saveData
    ? 'Browser Data Saver preference is on'
    : networkClass ?? 'Effective type unavailable';

  return (
    <p className={styles.networkEstimate} role="status" aria-live="polite">
      <strong>Browser estimate</strong>
      <span>{summary}{details.length ? ` · ${details.join(' · ')}` : ''}</span>
      <small>Approximate network hints only; the browser does not measure this room’s actual media throughput.</small>
    </p>
  );
}
