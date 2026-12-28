import { readdir, lstat, readFile, mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { spawn, type ChildProcessByStdio } from 'node:child_process';
import { join } from 'node:path';
import type { Readable } from 'node:stream';
import {
  MAX_MEDIA_RENDITION_DURATION_MS,
  MAX_MEDIA_RENDITION_OUTPUT_BYTES,
  MEDIA_RENDITION_PROFILES,
  MEDIA_RENDITION_SEGMENT_SECONDS,
  type MediaProcessingMetadata,
  type MediaProcessingAudioTrack,
  type MediaProcessingRendition,
  type MediaRenditionProfile,
} from '../../../packages/contracts/media-processing.ts';
import {
  audioInitName, audioPlaylistName, audioSegmentPattern, isAudioRenditionFile, validateAudioRenditionPlaylist,
} from '../../../packages/contracts/hls-audio-files.ts';
import type { AttemptProgressWriter } from './attempt-progress-writer.ts';
import type { SourceAudioTrack } from './source-audio-tracks.ts';
import { probeRemuxCompatibility, stopRemuxProbe } from './remux-probe.ts';

const PROFILE_TARGETS: Readonly<Record<MediaRenditionProfile, { width: number; height: number; videoBps: number; audioBps: number }>> = {
  '144p': { width: 256, height: 144, videoBps: 140_000, audioBps: 48_000 },
  '240p': { width: 426, height: 240, videoBps: 300_000, audioBps: 64_000 },
  '360p': { width: 640, height: 360, videoBps: 500_000, audioBps: 80_000 },
  '480p': { width: 854, height: 480, videoBps: 700_000, audioBps: 96_000 },
  '720p': { width: 1_280, height: 720, videoBps: 1_800_000, audioBps: 128_000 },
  '1080p': { width: 1_920, height: 1_080, videoBps: 3_500_000, audioBps: 160_000 },
};
const MAX_PLAYLIST_BYTES = 1024 * 1024;
const OUTPUT_CHECK_INTERVAL_MS = 500;
const PROCESS_STOP_GRACE_MS = 2_000;
const MAX_TOTAL_OUTPUT_BYTES = MAX_MEDIA_RENDITION_OUTPUT_BYTES;
const SEPARATE_AUDIO_BITRATE = 128_000;
const SEGMENT_NAME_PATTERN = /^segment_\d{5}\.m4s$/;
let activeChild: ChildProcessByStdio<null, Readable, Readable> | undefined;

export class HlsTranscodeError extends Error {
  constructor(readonly code: 'storage_limit' | 'transcode_timeout' | 'worker_error' | 'invalid_media') {
    super(code);
  }
}

export function stopHlsTranscode(): void {
  stopRemuxProbe();
  activeChild?.kill('SIGTERM');
  const child = activeChild;
  setTimeout(() => child?.kill('SIGKILL'), PROCESS_STOP_GRACE_MS).unref?.();
}

export async function transcodeHls(
  ffmpegPath: string,
  ffprobePath: string,
  inputPath: string,
  outputDirectory: string,
  cancelPath: string,
  metadata: MediaProcessingMetadata,
  audioTracks: SourceAudioTrack[],
  outputBudgetBytes: number,
  timeoutMs: number,
  reportProgress?: AttemptProgressWriter,
): Promise<MediaProcessingRendition[]> {
  if (metadata.durationMs > MAX_MEDIA_RENDITION_DURATION_MS) throw new HlsTranscodeError('invalid_media');
  if (outputBudgetBytes < 1) throw new HlsTranscodeError('storage_limit');
  const profiles = selectProfiles(metadata, outputBudgetBytes, audioTracks.length);
  if (profiles.length === 0) throw new HlsTranscodeError('storage_limit');

  await mkdir(outputDirectory, { recursive: true, mode: 0o700 });
  const startSize = await directoryBytes(outputDirectory);
  if (startSize > outputBudgetBytes) throw new HlsTranscodeError('storage_limit');

  const results: MediaProcessingRendition[] = [];
  const deadline = Date.now() + timeoutMs;
  const operationCount = profiles.length + audioTracks.length;
  let operationIndex = 0;
  for (let profileIndex = 0; profileIndex < profiles.length; profileIndex += 1) {
    const profile = profiles[profileIndex]!;
    if (await fileExists(cancelPath)) return [];
    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) throw new HlsTranscodeError('transcode_timeout');
    const profileDirectory = join(outputDirectory, profile);
    await mkdir(profileDirectory, { recursive: true, mode: 0o700 });
    const target = PROFILE_TARGETS[profile];
    const videoOperationIndex = operationIndex++;
    let copyTopRung = false;
    const runVideo = async (destination: string, copy: boolean) => {
      const timeLeft = deadline - Date.now();
      if (timeLeft <= 0) throw new HlsTranscodeError('transcode_timeout');
      await runFfmpeg({
        ffmpegPath, inputPath, outputDirectory: destination, cancelPath, timeoutMs: timeLeft,
        durationMs: metadata.durationMs, profileIndex: videoOperationIndex, profileCount: operationCount,
        reportProgress, profile, metadata, target, copyTopRung: copy, separateAudio: audioTracks.length > 0,
        onProgress: async () => {
          if (await directoryBytes(outputDirectory) > outputBudgetBytes) throw new HlsTranscodeError('storage_limit');
        },
      });
    };
    if (canRemux(metadata, profile, audioTracks.length > 0) && await probeRemuxCompatibility({
      ffprobePath, inputPath, durationMs: metadata.durationMs, timeoutMs: remainingMs,
      isCanceled: () => fileExists(cancelPath),
    })) {
      const temporary = await mkdtemp(join(profileDirectory, '.copy-'));
      try {
        await runVideo(temporary, true);
        if (await fileExists(cancelPath)) return [];
        await validateProfile(temporary, profile, metadata, target, true, [], audioTracks.length > 0);
        await validateCopiedSegments(temporary);
        for (const entry of await readdir(temporary)) await rename(join(temporary, entry), join(profileDirectory, entry));
        copyTopRung = true;
      } catch (error) {
        if (!(error instanceof HlsTranscodeError) || error.code !== 'invalid_media') throw error;
      } finally {
        await rm(temporary, { recursive: true, force: true });
      }
    }
    if (await fileExists(cancelPath)) return [];
    if (!copyTopRung) await runVideo(profileDirectory, false);
    if (profileIndex === 0) {
      for (const audioTrack of audioTracks) {
        if (await fileExists(cancelPath)) return [];
        const remainingAudioMs = deadline - Date.now();
        if (remainingAudioMs <= 0) throw new HlsTranscodeError('transcode_timeout');
        await runFfmpeg({
          ffmpegPath, inputPath, outputDirectory: profileDirectory, cancelPath, timeoutMs: remainingAudioMs,
          durationMs: metadata.durationMs, profileIndex: operationIndex++, profileCount: operationCount,
          reportProgress, profile, metadata, target, copyTopRung, separateAudio: true, audioTrack,
          onProgress: async () => {
            if (await directoryBytes(outputDirectory) > outputBudgetBytes) throw new HlsTranscodeError('storage_limit');
          },
        });
      }
    }
    await reportProgress?.('transcode', Math.max(1, Math.floor((operationIndex / operationCount) * 90)))
      .catch(() => undefined);
    if (await fileExists(cancelPath)) return [];
    results.push(await validateProfile(profileDirectory, profile, metadata, target, copyTopRung,
      profileIndex === 0 ? audioTracks : [], audioTracks.length > 0));
  }
  const totalBytes = await directoryBytes(outputDirectory);
  if (totalBytes > outputBudgetBytes || totalBytes > MAX_TOTAL_OUTPUT_BYTES) {
    throw new HlsTranscodeError('storage_limit');
  }
  return results;
}

function selectProfiles(metadata: MediaProcessingMetadata, outputBudgetBytes: number, audioTrackCount: number): MediaRenditionProfile[] {
  const sourceHeight = metadata.height;
  const profiles = MEDIA_RENDITION_PROFILES.filter((profile) => {
    const target = PROFILE_TARGETS[profile];
    return sourceHeight >= target.height;
  });
  const selected: MediaRenditionProfile[] = [];
  let estimatedBytes = audioTrackCount ? Math.ceil(metadata.durationMs * SEPARATE_AUDIO_BITRATE * audioTrackCount / 8_000 * 1.25) : 0;
  for (const profile of profiles) {
    const target = PROFILE_TARGETS[profile];
    const audioBps = metadata.audioCodec && !audioTrackCount ? target.audioBps : 0;
    const estimate = Math.ceil(metadata.durationMs * (target.videoBps + audioBps) / 8_000 * 1.25);
    if (estimatedBytes + estimate > outputBudgetBytes) break;
    estimatedBytes += estimate;
    selected.push(profile);
  }
  return selected;
}

function canRemux(metadata: MediaProcessingMetadata, profile: MediaRenditionProfile, separateAudio: boolean): boolean {
  const target = PROFILE_TARGETS[profile];
  return metadata.height === target.height && metadata.width === target.width &&
    metadata.videoCodec.toLowerCase() === 'h264' &&
    metadata.videoBitrateBps !== null && metadata.videoBitrateBps <= target.videoBps &&
    (separateAudio || !metadata.audioCodec);
}

async function validateCopiedSegments(directory: string): Promise<void> {
  const playlist = await readFile(join(directory, 'index.m3u8'), 'utf8');
  const durations = [...playlist.matchAll(/^#EXTINF:([\d.]+),/gm)].map((match) => Number(match[1]));
  if (!durations.length || durations.some((duration) => !Number.isFinite(duration) || duration <= 0 ||
    duration > MEDIA_RENDITION_SEGMENT_SECONDS + 0.1)) throw new HlsTranscodeError('invalid_media');
}

async function runFfmpeg(options: {
  ffmpegPath: string;
  inputPath: string;
  outputDirectory: string;
  cancelPath: string;
  timeoutMs: number;
  durationMs: number;
  profileIndex: number;
  profileCount: number;
  reportProgress: AttemptProgressWriter | undefined;
  onProgress: () => Promise<void>;
  profile: MediaRenditionProfile;
  metadata: MediaProcessingMetadata;
  target: { width: number; height: number; videoBps: number; audioBps: number };
  copyTopRung: boolean;
  separateAudio: boolean;
  audioTrack?: SourceAudioTrack;
}): Promise<void> {
  const {
    ffmpegPath, inputPath, outputDirectory, cancelPath, timeoutMs, onProgress, profile, metadata, target,
    copyTopRung, durationMs, profileIndex, profileCount, reportProgress, separateAudio, audioTrack,
  } = options;
  const videoHeight = Number(profile.slice(0, -1));
  const args = [
    '-hide_banner', '-loglevel', 'error', '-nostdin', '-y',
    '-progress', 'pipe:1', '-nostats',
    '-protocol_whitelist', 'file,pipe',
    '-i', inputPath,
  ];
  if (audioTrack) {
    args.push('-map', `0:a:${audioTrack.ordinal}`, '-vn', '-c:a', 'aac', '-b:a', String(SEPARATE_AUDIO_BITRATE), '-ac', '2', '-ar', '48000');
  } else if (copyTopRung) {
    args.push('-map', '0:v:0');
    if (metadata.audioCodec && !separateAudio) args.push('-map', '0:a:0?');
    args.push('-c:v', 'copy');
    if (metadata.audioCodec && !separateAudio) args.push('-c:a', 'copy');
  } else {
    args.push('-map', '0:v:0');
    if (metadata.audioCodec && !separateAudio) args.push('-map', '0:a:0?');
    args.push(
      '-vf', `scale=${target.width}:${videoHeight}:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main', '-pix_fmt', 'yuv420p',
      '-b:v', String(target.videoBps), '-maxrate', String(target.videoBps), '-bufsize', String(target.videoBps * 2),
      '-g', '180', '-keyint_min', '1', '-sc_threshold', '0', '-force_key_frames', `expr:gte(t,n_forced*${MEDIA_RENDITION_SEGMENT_SECONDS})`,
    );
    if (metadata.audioCodec && !separateAudio) args.push('-c:a', 'aac', '-b:a', String(target.audioBps), '-ac', '2', '-ar', '48000');
  }
  args.push(
    '-f', 'hls',
    '-hls_segment_type', 'fmp4',
    '-hls_time', String(MEDIA_RENDITION_SEGMENT_SECONDS),
    '-hls_playlist_type', 'vod',
    '-hls_fmp4_init_filename', audioTrack ? audioInitName(audioTrack.id) : 'init.mp4',
    '-hls_segment_filename', join(outputDirectory, audioTrack ? `audio_${audioTrack.id}_segment_%05d.m4s` : 'segment_%05d.m4s'),
    join(outputDirectory, audioTrack ? audioPlaylistName(audioTrack.id) : 'index.m3u8'),
  );

  const child = spawn(ffmpegPath, args, {
    shell: false,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH ?? '', LANG: 'C', LC_ALL: 'C' },
  });
  activeChild = child;
  let progressBuffer = '';
  let outputTimeUs = 0;
  child.stdout.on('data', (chunk: Buffer | string) => {
    const text = Buffer.isBuffer(chunk) ? chunk.toString('ascii') : chunk;
    progressBuffer += text;
    if (Buffer.byteLength(progressBuffer) > 4_096) progressBuffer = progressBuffer.slice(-4_096);
    let newline = progressBuffer.indexOf('\n');
    while (newline >= 0) {
      const line = progressBuffer.slice(0, newline).trim();
      progressBuffer = progressBuffer.slice(newline + 1);
      const match = /^out_time_us=(\d{1,15})$/.exec(line);
      if (match) {
        const parsed = Number(match[1]);
        if (Number.isSafeInteger(parsed) && parsed >= outputTimeUs) {
          outputTimeUs = parsed;
          const fraction = Math.min(1, outputTimeUs / (durationMs * 1_000));
          const progress = Math.max(1, Math.min(90,
            Math.floor(((profileIndex + fraction) / profileCount) * 90)));
          void reportProgress?.('transcode', progress).catch(() => undefined);
        }
      }
      newline = progressBuffer.indexOf('\n');
    }
  });
  // Drain stderr while discarding media-controlled diagnostics.
  child.stderr.resume();
  let canceled = false;
  let timedOut = false;
  let outputFailure: Error | undefined;
  let checkingOutput = false;
  const stop = (error?: Error) => {
    if (error) outputFailure = error;
    if (child.exitCode !== null || child.signalCode !== null) return;
    child.kill('SIGTERM');
    const hardKill = setTimeout(() => child.kill('SIGKILL'), PROCESS_STOP_GRACE_MS);
    hardKill.unref?.();
  };
  const timeout = setTimeout(() => {
    timedOut = true;
    stop();
  }, timeoutMs);
  const monitor = setInterval(() => {
    void fileExists(cancelPath).then((shouldCancel) => {
      if (shouldCancel) {
        canceled = true;
        stop();
      }
    }).catch((error: unknown) => {
      stop(error instanceof Error ? error : new HlsTranscodeError('worker_error'));
    });
    // Large multi-track outputs can take longer than one interval to measure.
    if (!checkingOutput) {
      checkingOutput = true;
      void onProgress().catch((error: unknown) => {
        stop(error instanceof Error ? error : new HlsTranscodeError('worker_error'));
      }).finally(() => { checkingOutput = false; });
    }
  }, OUTPUT_CHECK_INTERVAL_MS);
  monitor.unref?.();

  try {
    const exitCode = await new Promise<number>((resolveExit, reject) => {
      child.once('error', reject);
      child.once('close', (code) => resolveExit(code ?? -1));
    });
    if (canceled) return;
    if (outputFailure) throw outputFailure;
    if (timedOut) throw new HlsTranscodeError('transcode_timeout');
    if (exitCode !== 0) throw new HlsTranscodeError('invalid_media');
  } catch (error) {
    if (canceled) return;
    if (error instanceof HlsTranscodeError) throw error;
    if (isMissing(error)) throw new HlsTranscodeError('worker_error');
    throw new HlsTranscodeError('worker_error');
  } finally {
    clearTimeout(timeout);
    clearInterval(monitor);
    if (activeChild === child) activeChild = undefined;
  }
}

async function validateProfile(
  profileDirectory: string,
  profile: MediaRenditionProfile,
  metadata: MediaProcessingMetadata,
  target: { videoBps: number; audioBps: number },
  copyTopRung: boolean,
  sourceAudioTracks: readonly SourceAudioTrack[],
  separateAudio: boolean,
): Promise<MediaProcessingRendition> {
  const entries = await readdir(profileDirectory, { withFileTypes: true });
  const files = new Set<string>();
  let segmentCount = 0;
  let totalBytes = 0;
  for (const entry of entries) {
    if (!entry.isFile() || entry.isSymbolicLink() ||
      (entry.name !== 'index.m3u8' && entry.name !== 'init.mp4' && !SEGMENT_NAME_PATTERN.test(entry.name) &&
        !isAudioRenditionFile(entry.name, sourceAudioTracks))) {
      throw new HlsTranscodeError('invalid_media');
    }
    const filePath = join(profileDirectory, entry.name);
    const info = await lstat(filePath);
    if (!info.isFile() || info.isSymbolicLink() || info.size < 1) throw new HlsTranscodeError('invalid_media');
    totalBytes += info.size;
    if (!Number.isSafeInteger(totalBytes) || totalBytes > MAX_TOTAL_OUTPUT_BYTES) {
      throw new HlsTranscodeError('storage_limit');
    }
    files.add(entry.name);
    if (SEGMENT_NAME_PATTERN.test(entry.name)) {
      segmentCount += 1;
    }
  }
  if (!files.has('index.m3u8') || !files.has('init.mp4') || segmentCount < 1 || segmentCount > 14_400) {
    throw new HlsTranscodeError('invalid_media');
  }
  const playlistPath = join(profileDirectory, 'index.m3u8');
  const playlistInfo = await lstat(playlistPath);
  if (!playlistInfo.isFile() || playlistInfo.isSymbolicLink() || playlistInfo.size > MAX_PLAYLIST_BYTES) {
    throw new HlsTranscodeError('invalid_media');
  }
  const playlist = await readFile(playlistPath, 'utf8');
  const lines = playlist.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const listedSegments = lines.filter((line) => !line.startsWith('#'));
  if (!lines.includes('#EXTM3U') || !lines.includes('#EXT-X-ENDLIST') || listedSegments.length !== segmentCount ||
    listedSegments.some((name) => !SEGMENT_NAME_PATTERN.test(name) || !files.has(name)) ||
    !lines.some((line) => line === '#EXT-X-MAP:URI="init.mp4"' || line === '#EXT-X-MAP:URI=init.mp4')) {
    throw new HlsTranscodeError('invalid_media');
  }
  const audioTracks: MediaProcessingAudioTrack[] = [];
  for (const source of sourceAudioTracks) {
    const count = [...files].filter((name) => audioSegmentPattern(source.id).test(name)).length;
    if (count < 1 || count > 14_400 || !files.has(audioPlaylistName(source.id)) || !files.has(audioInitName(source.id))) {
      throw new HlsTranscodeError('invalid_media');
    }
    const track = { id: source.id, language: source.language, name: source.name, segmentCount: count };
    const path = join(profileDirectory, audioPlaylistName(source.id));
    const info = await lstat(path);
    if (!info.isFile() || info.isSymbolicLink() || info.size > MAX_PLAYLIST_BYTES ||
      !validateAudioRenditionPlaylist(await readFile(path, 'utf8'), track, files)) throw new HlsTranscodeError('invalid_media');
    audioTracks.push(track);
  }
  const { width: targetWidth, height: targetHeight } = PROFILE_TARGETS[profile];
  const scale = Math.min(targetWidth / metadata.width, targetHeight / metadata.height, 1);
  const width = Math.max(2, Math.floor((metadata.width * scale) / 2) * 2);
  const outputHeight = Math.max(2, Math.floor((metadata.height * scale) / 2) * 2);
  return {
    profile,
    width,
    height: Math.min(targetHeight, outputHeight),
    videoCodec: 'h264',
    audioCodec: metadata.audioCodec ? 'aac' : null,
    videoBitrateBps: copyTopRung ? metadata.videoBitrateBps ?? target.videoBps : target.videoBps,
    audioBitrateBps: metadata.audioCodec
      ? separateAudio ? SEPARATE_AUDIO_BITRATE : copyTopRung ? metadata.audioBitrateBps ?? target.audioBps : target.audioBps
      : null,
    segmentCount,
    totalBytes,
    ...(audioTracks.length ? { audioTracks } : {}),
  };
}

async function directoryBytes(path: string): Promise<number> {
  let total = 0;
  const entries = await readdir(path, { withFileTypes: true });
  for (const entry of entries) {
    const childPath = join(path, entry.name);
    if (entry.isSymbolicLink()) throw new HlsTranscodeError('invalid_media');
    if (entry.isDirectory()) total += await directoryBytes(childPath);
    else if (entry.isFile()) {
      const info = await lstat(childPath);
      if (!info.isFile() || info.isSymbolicLink()) throw new HlsTranscodeError('invalid_media');
      total += info.size;
    } else throw new HlsTranscodeError('invalid_media');
    if (!Number.isSafeInteger(total) || total > MAX_TOTAL_OUTPUT_BYTES) throw new HlsTranscodeError('storage_limit');
  }
  return total;
}

async function fileExists(path: string): Promise<boolean> {
  try {
    const info = await lstat(path);
    return info.isFile() && !info.isSymbolicLink();
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

function isMissing(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT';
}
