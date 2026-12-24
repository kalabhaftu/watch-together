'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { HugeiconsIcon } from '@hugeicons/react';
import {
  Wifi01Icon,
  WifiError01Icon,
  WifiHighIcon,
  WifiLowIcon,
  WifiMediumSignalIcon,
  WifiOff01Icon,
} from '@hugeicons/core-free-icons';
import {
  useBrowserNetworkEstimate,
  type NetworkQualitySnapshot,
} from '../media-playback/use-browser-network-estimate';
import { useNetworkSpeedTest } from '../media-playback/use-network-speed-test';
import styles from './network-status-indicator.module.css';

type SignalLevel = 'strong' | 'medium' | 'low' | 'offline' | 'unsupported' | 'checking';

const signalIcons = {
  strong: WifiHighIcon,
  medium: WifiMediumSignalIcon,
  low: WifiLowIcon,
  offline: WifiOff01Icon,
  unsupported: WifiError01Icon,
  checking: Wifi01Icon,
} as const;

const signalLabels: Record<SignalLevel, string> = {
  strong: 'Strong signal',
  medium: 'Fair signal',
  low: 'Weak signal',
  offline: 'Offline',
  unsupported: 'Connection estimate unavailable',
  checking: 'Checking connection',
};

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

function readSignalLevel(estimate: NetworkQualitySnapshot): SignalLevel {
  if (estimate.state === 'checking') return 'checking';
  if (!estimate.online) return 'offline';
  if (estimate.state === 'unsupported') return 'unsupported';
  if (
    estimate.effectiveType === null &&
    estimate.downlinkMbps === null &&
    estimate.rttMs === null &&
    !estimate.saveData
  ) {
    return 'unsupported';
  }
  if (estimate.effectiveType === 'slow-2g' || estimate.effectiveType === '2g') return 'low';
  if (estimate.effectiveType === '3g') return 'medium';
  if (
    (estimate.downlinkMbps !== null && estimate.downlinkMbps < 0.5) ||
    (estimate.rttMs !== null && estimate.rttMs > 400)
  ) {
    return 'low';
  }
  if (
    (estimate.downlinkMbps !== null && estimate.downlinkMbps < 1.5) ||
    (estimate.rttMs !== null && estimate.rttMs > 200)
  ) {
    return 'medium';
  }
  return 'strong';
}

function readEstimateSummary(estimate: NetworkQualitySnapshot) {
  if (estimate.state !== 'available' || !estimate.online) return { summary: '', details: [] as string[] };
  const details = [
    estimate.downlinkMbps === null ? null : formatEstimate(estimate.downlinkMbps, 'Mbps'),
    estimate.rttMs === null ? null : formatEstimate(estimate.rttMs, 'ms RTT'),
  ].filter((item): item is string => item !== null);
  const networkClass = effectiveTypeLabel(estimate.effectiveType);
  const summary = estimate.saveData
    ? 'Browser Data Saver preference is on'
    : networkClass ?? (estimate.estimateSource === 'app-round-trip' ? 'App round-trip' : 'Effective type unavailable');
  return { summary, details };
}

function formatMeasuredDownload(mbps: number): string {
  if (mbps >= 100) return `${Math.round(mbps)} Mbps`;
  if (mbps >= 10) return `${mbps.toFixed(1)} Mbps`;
  return `${mbps.toFixed(2)} Mbps`;
}

export function NetworkStatusIndicator() {
  const estimate = useBrowserNetworkEstimate();
  const speedTest = useNetworkSpeedTest();
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  const close = useCallback(() => {
    setOpen(false);
    setPinned(false);
  }, []);

  useEffect(() => {
    if (!open) speedTest.cancel();
  }, [open, speedTest.cancel]);

  useEffect(() => {
    if (!open) return;
    function handlePointerDown(event: PointerEvent) {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) close();
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      close();
      buttonRef.current?.focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [close, open]);

  const level = readSignalLevel(estimate);
  const { summary, details } = readEstimateSummary(estimate);
  const accessibleSummary = [
    signalLabels[level],
    summary,
    ...details,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div
      ref={rootRef}
      className={styles.root}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse') setOpen(true);
      }}
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse' && !pinned) setOpen(false);
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={styles.trigger}
        data-level={level}
        aria-label={`Network quality: ${accessibleSummary}`}
        title={`Network quality: ${accessibleSummary}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          if (pinned) close();
          else {
            setOpen(true);
            setPinned(true);
          }
        }}
      >
        <HugeiconsIcon icon={signalIcons[level]} size={20} aria-hidden />
      </button>
      {open ? (
        <div id={panelId} className={styles.panel} role="dialog" aria-label="Network quality details">
          {estimate.state === 'checking' ? (
            <p className={styles.line} role="status">
              Checking browser connection estimate…
            </p>
          ) : !estimate.online ? (
            <p className={styles.line} role="status">
              Browser reports that this device is offline.
            </p>
          ) : estimate.state === 'unsupported' ? (
            <p className={styles.line} role="status">
              Connection estimate unavailable in this browser.
            </p>
          ) : (
            <p className={styles.estimate} role="status" aria-live="polite">
              <strong>Connection estimate</strong>
              <span>
                {summary}
                {details.length ? ` · ${details.join(' · ')}` : ''}
              </span>
              <small>
                {estimate.estimateSource === 'app-round-trip'
                  ? 'Round-trip to the app only; this does not measure room media throughput.'
                  : 'Approximate browser hints; this does not measure room media throughput.'}
              </small>
            </p>
          )}
          <div className={styles.speedTest}>
            <button
              className={styles.speedButton}
              type="button"
              disabled={speedTest.state.state === 'testing'}
              onClick={() => void speedTest.measure()}
            >
              {speedTest.state.state === 'testing'
                ? 'Measuring download\u2026'
                : speedTest.state.state === 'done'
                  ? 'Test download speed again'
                  : 'Test download speed'}
            </button>
            {speedTest.state.state === 'testing' ? (
              <p className={styles.line} role="status">
                Downloading a 512 KiB sample from this app.
              </p>
            ) : null}
            {speedTest.state.state === 'done' ? (
              <p className={styles.speedResult} role="status">
                Measured download: <strong>{formatMeasuredDownload(speedTest.state.mbps)}</strong>
                <small>
                  512 KiB from this app in {Math.round(speedTest.state.durationMs)} ms. One request per test.
                </small>
              </p>
            ) : null}
            {speedTest.state.state === 'error' ? (
              <p className={styles.speedError} role="alert">
                {speedTest.state.message}
              </p>
            ) : null}
            <small className={styles.speedNote}>
              Only runs when you press the button. It measures this app's download speed, not room media quality.
            </small>
          </div>
        </div>
      ) : null}
    </div>
  );
}
