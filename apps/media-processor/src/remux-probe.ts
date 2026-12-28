import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';
import { MEDIA_RENDITION_SEGMENT_SECONDS } from '../../../packages/contracts/media-processing.ts';

const MAX_PROBE_OUTPUT_BYTES = 16 * 1024 * 1024;
const MAX_PROBE_MS = 30_000;
const BOUNDARY_TOLERANCE_SECONDS = 0.05;
let activeProbe: ChildProcessByStdio<null, Readable, Readable> | undefined;
let probeStopped = false;

export function stopRemuxProbe(): void {
  probeStopped = true;
  activeProbe?.kill('SIGKILL');
}

/** Check the entire keyframe timeline before copying video into aligned HLS segments. */
export async function probeRemuxCompatibility(options: {
  ffprobePath: string;
  inputPath: string;
  durationMs: number;
  timeoutMs: number;
  isCanceled(): Promise<boolean>;
}): Promise<boolean> {
  const child = spawn(options.ffprobePath, [
    '-v', 'error', '-protocol_whitelist', 'file,pipe', '-select_streams', 'v:0',
    '-skip_frame', 'nokey', '-show_frames', '-show_streams',
    '-show_entries', 'frame=key_frame,pict_type,best_effort_timestamp_time:frame_side_data=:stream=codec_name,profile,pix_fmt',
    '-of', 'compact=p=1:nk=0', options.inputPath,
  ], {
    shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { PATH: process.env.PATH ?? '', LANG: 'C', LC_ALL: 'C' },
  });
  probeStopped = false;
  activeProbe = child;
  child.stderr.resume();
  let valid = true;
  let streamSeen = false;
  let firstFrameSeen = false;
  let nextBoundary = MEDIA_RENDITION_SEGMENT_SECONDS;
  let lastTimestamp = -Infinity;
  let bytes = 0;
  let pending = '';
  const end = (line: string) => {
    const [kind, ...fields] = line.trim().split('|');
    const values = new Map<string, string>(fields.map((field): [string, string] => {
      const index = field.indexOf('=');
      return index < 0 ? [field, ''] : [field.slice(0, index), field.slice(index + 1)];
    }));
    if (kind === 'stream') {
      streamSeen = true;
      valid &&= values.get('codec_name') === 'h264' && values.get('pix_fmt') === 'yuv420p' &&
        ['Baseline', 'Constrained Baseline', 'Main', 'High'].includes(values.get('profile') ?? '');
    } else if (kind === 'frame') {
      const timestamp = Number(values.get('best_effort_timestamp_time'));
      if (values.get('key_frame') !== '1' || values.get('pict_type') !== 'I' ||
        !Number.isFinite(timestamp) || timestamp < lastTimestamp) { valid = false; return; }
      if (!firstFrameSeen) {
        firstFrameSeen = true;
        if (Math.abs(timestamp) > 0.001) valid = false;
      }
      lastTimestamp = timestamp;
      if (nextBoundary < (options.durationMs / 1_000) - BOUNDARY_TOLERANCE_SECONDS) {
        if (timestamp > nextBoundary + BOUNDARY_TOLERANCE_SECONDS) valid = false;
        else if (timestamp >= nextBoundary - 0.000001) nextBoundary += MEDIA_RENDITION_SEGMENT_SECONDS;
      }
    }
  };
  child.stdout.on('data', (chunk: Buffer | string) => {
    const value = Buffer.isBuffer(chunk) ? chunk.toString('utf8') : chunk;
    bytes += Buffer.byteLength(value);
    if (bytes > MAX_PROBE_OUTPUT_BYTES) { valid = false; child.kill('SIGKILL'); return; }
    pending += value;
    let newline = pending.indexOf('\n');
    while (newline >= 0) {
      end(pending.slice(0, newline));
      pending = pending.slice(newline + 1);
      newline = pending.indexOf('\n');
    }
    if (!valid) child.kill('SIGKILL');
  });
  const timeout = setTimeout(() => { valid = false; child.kill('SIGKILL'); }, Math.min(MAX_PROBE_MS, options.timeoutMs));
  const cancellation = setInterval(() => {
    void options.isCanceled().then((canceled) => {
      if (canceled) { valid = false; child.kill('SIGKILL'); }
    }).catch(() => { valid = false; child.kill('SIGKILL'); });
  }, 500);
  try {
    const code = await new Promise<number>((resolve) => {
      child.once('error', () => resolve(-1));
      child.once('close', (exitCode) => resolve(exitCode ?? -1));
    });
    if (probeStopped) throw new Error('remux_probe_stopped');
    if (pending.trim()) end(pending);
    return code === 0 && valid && streamSeen && firstFrameSeen &&
      nextBoundary >= (options.durationMs / 1_000) - BOUNDARY_TOLERANCE_SECONDS;
  } finally {
    clearTimeout(timeout);
    clearInterval(cancellation);
    if (activeProbe === child) activeProbe = undefined;
  }
}
