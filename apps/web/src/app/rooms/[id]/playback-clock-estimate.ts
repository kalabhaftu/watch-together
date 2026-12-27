const SAMPLE_MAX_AGE_MS = 60_000;
const MAX_ROUND_TRIP_MS = 30_000;
const MAX_SAMPLES = 8;

type ClockSample = { offsetMs: number; roundTripMs: number; measuredAt: number };
export type PlaybackClockEstimate = { offsetMs: number; samples: ClockSample[] };

function bestSample(samples: ClockSample[]): ClockSample | null {
  return samples.reduce<ClockSample | null>((best, sample) =>
    !best || sample.roundTripMs <= best.roundTripMs ? sample : best, null);
}

export function createPlaybackClockEstimate(): PlaybackClockEstimate {
  return { offsetMs: 0, samples: [] };
}

/** Prefer the lowest-latency recent request when estimating the server clock. */
export function recordPlaybackClockRequest(
  clock: PlaybackClockEstimate, serverTime: string, sentAt: number, receivedAt: number,
): PlaybackClockEstimate {
  const serverMs = Date.parse(serverTime);
  const roundTripMs = receivedAt - sentAt;
  if (!Number.isFinite(serverMs) || !Number.isFinite(roundTripMs) || roundTripMs < 0 || roundTripMs > MAX_ROUND_TRIP_MS) return clock;
  const samples = [
    ...clock.samples.filter((sample) => receivedAt >= sample.measuredAt && receivedAt - sample.measuredAt <= SAMPLE_MAX_AGE_MS),
    { offsetMs: serverMs - (sentAt + roundTripMs / 2), roundTripMs, measuredAt: receivedAt },
  ].slice(-MAX_SAMPLES);
  return { offsetMs: bestSample(samples)?.offsetMs ?? clock.offsetMs, samples };
}

/** Stream timestamps have no measured return trip, so use them only without a fresh request sample. */
export function recordPlaybackClockEvent(clock: PlaybackClockEstimate, serverMs: number, receivedAt: number): PlaybackClockEstimate {
  if (!Number.isFinite(serverMs)) return clock;
  const samples = clock.samples.filter((sample) => receivedAt >= sample.measuredAt && receivedAt - sample.measuredAt <= SAMPLE_MAX_AGE_MS);
  return { offsetMs: bestSample(samples)?.offsetMs ?? serverMs - receivedAt, samples };
}
