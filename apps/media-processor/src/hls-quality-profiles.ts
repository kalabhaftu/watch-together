import { MEDIA_RENDITION_PROFILES, type MediaRenditionProfile } from '../../../packages/contracts/media-processing.ts';

type QualityTarget = Readonly<{ width: number; height: number; videoBps: number; audioBps: number }>;
type QualityTargets = Readonly<Record<MediaRenditionProfile, QualityTarget>>;

const DEFAULT_TARGETS: QualityTargets = {
  '144p': { width: 256, height: 144, videoBps: 140_000, audioBps: 48_000 },
  '240p': { width: 426, height: 240, videoBps: 300_000, audioBps: 64_000 },
  '360p': { width: 640, height: 360, videoBps: 500_000, audioBps: 80_000 },
  '480p': { width: 854, height: 480, videoBps: 700_000, audioBps: 96_000 },
  '720p': { width: 1_280, height: 720, videoBps: 1_800_000, audioBps: 128_000 },
  '1080p': { width: 1_920, height: 1_080, videoBps: 3_500_000, audioBps: 160_000 },
};

const VIDEO_BOUNDS: Readonly<Record<MediaRenditionProfile, readonly [number, number]>> = {
  '144p': [80_000, 300_000],
  '240p': [120_000, 600_000],
  '360p': [200_000, 1_200_000],
  '480p': [350_000, 2_000_000],
  '720p': [700_000, 4_000_000],
  '1080p': [1_500_000, 8_000_000],
};

function readBitrate(
  env: NodeJS.ProcessEnv, name: string, fallback: number, min: number, max: number,
): number {
  const raw = env[name];
  if (raw === undefined) return fallback;
  const value = raw.trim();
  const parsed = /^[1-9]\d*$/.test(value) ? Number(value) : NaN;
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) {
    throw new Error(`${name} must be an integer from ${min} to ${max} bits per second.`);
  }
  return parsed;
}

export function readHlsQualityTargets(env: NodeJS.ProcessEnv): {
  targets: QualityTargets;
  separateAudioBps: number;
} {
  const targets = { ...DEFAULT_TARGETS };
  let previousVideoBps = 0;
  for (const profile of MEDIA_RENDITION_PROFILES) {
    const base = DEFAULT_TARGETS[profile];
    const prefix = `MEDIA_HLS_${profile.toUpperCase()}`;
    const [min, max] = VIDEO_BOUNDS[profile];
    const videoBps = readBitrate(env, `${prefix}_VIDEO_BPS`, base.videoBps, min, max);
    const audioBps = readBitrate(env, `${prefix}_AUDIO_BPS`, base.audioBps, 32_000, 256_000);
    if (videoBps <= previousVideoBps) {
      throw new Error(`${prefix}_VIDEO_BPS must exceed the preceding profile's video bitrate.`);
    }
    targets[profile] = { ...base, videoBps, audioBps };
    previousVideoBps = videoBps;
  }
  return {
    targets,
    separateAudioBps: readBitrate(env, 'MEDIA_HLS_SEPARATE_AUDIO_BPS', 128_000, 32_000, 256_000),
  };
}
