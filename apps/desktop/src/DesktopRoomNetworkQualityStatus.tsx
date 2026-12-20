import type { NetworkQualitySnapshot } from '../../../packages/contracts/network-quality';
import { useDesktopNetworkEstimate } from './useDesktopNetworkEstimate';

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

function estimateContent(estimate: NetworkQualitySnapshot) {
  if (estimate.state === 'checking') return 'Checking WebView connection estimate…';
  if (!estimate.online) return 'WebView reports that this device is offline.';
  if (estimate.state === 'unsupported') return 'Connection estimate unavailable in this WebView.';

  const details = [
    estimate.downlinkMbps === null ? null : formatEstimate(estimate.downlinkMbps, 'Mbps'),
    estimate.rttMs === null ? null : formatEstimate(estimate.rttMs, 'ms RTT'),
  ].filter((item): item is string => item !== null);
  const summary = estimate.saveData
    ? 'WebView Data Saver preference is on'
    : effectiveTypeLabel(estimate.effectiveType) ?? 'Effective type unavailable';

  return `${summary}${details.length ? ` · ${details.join(' · ')}` : ''}`;
}

export function DesktopRoomNetworkQualityStatus() {
  const estimate = useDesktopNetworkEstimate();

  if (estimate.state !== 'available' || !estimate.online) {
    return <p className="desktop-room-network-estimate" role="status">{estimateContent(estimate)}</p>;
  }

  return (
    <p className="desktop-room-network-estimate" role="status" aria-live="polite">
      <strong>WebView estimate</strong>
      <span>{estimateContent(estimate)}</span>
      <small>Approximate network hints only; the WebView does not measure this room’s actual media throughput.</small>
    </p>
  );
}
