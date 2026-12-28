import { lstat, statfs } from 'node:fs/promises';
import { isAbsolute, join, parse, relative, resolve, sep } from 'node:path';
import { readMediaProbeTimeoutMs, readMediaTranscodeTimeoutMs } from '../packages/contracts/media-processing.ts';

const errors = [];
const notes = [];

function fail(message) {
  errors.push(message);
}

function integer(name, minimum, maximum = Number.MAX_SAFE_INTEGER) {
  const value = process.env[name]?.trim() ?? '';
  if (!/^(?:0|[1-9]\d*)$/.test(value)) {
    fail(name + ' must be a decimal integer.');
    return null;
  }
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < minimum || number > maximum) {
    fail(name + ' is outside the supported range.');
    return null;
  }
  return number;
}

function directoryPath(name) {
  const value = process.env[name]?.trim();
  if (!value || !isAbsolute(value) || resolve(value) === parse(value).root) {
    fail(name + ' must be an absolute directory path below the filesystem root.');
    return null;
  }
  return resolve(value);
}

function overlaps(first, second) {
  const inside = (parent, child) => {
    const path = relative(parent, child);
    return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep));
  };
  return inside(first, second) || inside(second, first);
}

function connection(name, protocols, validatePath) {
  try {
    const url = new URL(process.env[name] ?? '');
    if (!protocols.includes(url.protocol) || !url.hostname || url.hash || !validatePath(url)) throw new Error();
    // Decode credentials here as the worker does, without printing them.
    decodeURIComponent(url.username);
    decodeURIComponent(url.password);
  } catch {
    fail(name + ' is missing or has an invalid connection URL.');
  }
}

async function inspectDirectory(path, label, uid, gid, optional = false) {
  if (!path) return null;
  try {
    let current = parse(path).root;
    const parts = relative(current, path).split(sep).filter(Boolean);
    for (const part of parts) {
      current = join(current, part);
      let info;
      try { info = await lstat(current); }
      catch (error) {
        if (optional && current === path && error.code === 'ENOENT') return null;
        throw error;
      }
      if (!info.isDirectory() || info.isSymbolicLink()) throw new Error();
    }
    const info = await lstat(path);
    if ((uid !== null && info.uid !== uid) || (gid !== null && info.gid !== gid)) {
      fail(label + ' must be owned by the configured storage UID and GID.');
    }
    if ((info.mode & 0o077) !== 0 || (info.mode & 0o700) !== 0o700) {
      fail(label + ' must grant the owner rwx and deny group/other access.');
    }
    return info;
  } catch {
    fail(label + ' must exist as a real directory without symbolic links.');
    return null;
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 2 || args[0] !== '--env-file' || !isAbsolute(args[1])) {
    throw new Error('Usage: node scripts/media-processing-preflight.mjs --env-file <absolute-path>');
  }
  if (process.platform !== 'linux') throw new Error('Run this host preflight on the Linux Compose host.');
  try { process.loadEnvFile(args[1]); }
  catch { throw new Error('The environment file could not be loaded.'); }

  const release = process.env.WATCH_MEDIA_RELEASE?.trim() ?? '';
  if (!/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(release)) fail('WATCH_MEDIA_RELEASE must be a valid image tag.');
  const uid = integer('WATCH_MEDIA_UID', 0, 4_294_967_294);
  const gid = integer('WATCH_MEDIA_GID', 0, 4_294_967_294);
  integer('MEDIA_STORAGE_LIMIT_BYTES', 1);
  for (const [read, value] of [
    [readMediaProbeTimeoutMs, process.env.MEDIA_PROBE_TIMEOUT_MS],
    [readMediaTranscodeTimeoutMs, process.env.MEDIA_TRANSCODE_TIMEOUT_MS],
  ]) {
    try { read(value); } catch (error) { fail(error.message); }
  }
  connection('DATABASE_URL', ['postgres:', 'postgresql:'], (url) => url.pathname.length > 1);
  connection('REDIS_URL', ['redis:', 'rediss:'], (url) => !url.search && /^\/?\d*$/.test(url.pathname));
  const flag = process.env.MEDIA_PROCESSING_ENABLED?.trim();
  if (flag && flag !== 'true' && flag !== 'false') fail('MEDIA_PROCESSING_ENABLED must be true or false.');
  if (flag !== 'true') notes.push('The API flag is off. Enable it only after both containers are healthy.');
  if (uid === 0) notes.push('The containers would run as root. Review the storage ownership before activation.');

  const media = directoryPath('MEDIA_STORAGE_PATH');
  const ipc = directoryPath('MEDIA_PROCESSING_IPC_PATH');
  if (media && ipc && overlaps(media, ipc)) fail('Media and IPC directories must be separate trees.');
  const mediaInfo = await inspectDirectory(media, 'Media root', uid, gid);
  const ipcInfo = await inspectDirectory(ipc, 'IPC root', uid, gid);
  if (mediaInfo) {
    const input = await inspectDirectory(join(media, '.processing-input'), 'Processing input', uid, gid, true);
    if (input && input.dev !== mediaInfo.dev) fail('Processing input must share the media filesystem for hard links.');
  }
  if (ipcInfo) {
    await inspectDirectory(join(ipc, 'cancel'), 'IPC cancel directory', uid, gid);
    await inspectDirectory(join(ipc, 'outbox'), 'IPC outbox directory', uid, gid);
  }
  for (const [path, label] of [[media, 'Media'], [ipc, 'IPC']]) {
    if (!path) continue;
    try {
      const space = await statfs(path, { bigint: true });
      notes.push(label + ' filesystem available bytes: ' + (space.bavail * space.bsize).toString());
    } catch { /* Directory errors are reported above. */ }
  }
  for (const note of notes) console.log('Note: ' + note);
  if (errors.length) {
    for (const error of errors) console.error('Error: ' + error);
    process.exitCode = 1;
    return;
  }
  console.log('Host configuration passed. Check Compose configuration and container health before enabling processing.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
