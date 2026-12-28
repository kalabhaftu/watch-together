import { constants } from 'node:fs';
import { createHash } from 'node:crypto';
import { lstat, mkdir, open, readdir } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'node:path';

const MAX_FILES = 200_000;
const MAX_MANIFEST_BYTES = 64 * 1024 * 1024;
const MAX_DEPTH = 32;
const DIGEST = /^[a-f0-9]{64}$/;
const NOFOLLOW = constants.O_NOFOLLOW ?? 0;
const RESERVED = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;

export function argumentsFor(argv, names) {
  const values = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i];
    if (!names.includes(key) || Object.hasOwn(values, key) || !argv[i + 1] || argv[i + 1].startsWith('--')) {
      throw new Error('Invalid or repeated command arguments.');
    }
    values[key] = argv[i + 1];
  }
  if (names.some((key) => !values[key])) throw new Error('Missing required command arguments.');
  return values;
}

export function absolutePath(value, label) {
  if (typeof value !== 'string' || !isAbsolute(value) || value.includes('\0')) {
    throw new Error(label + ' must be an absolute path.');
  }
  return resolve(value);
}

export function pathsOverlap(a, b) {
  const inside = (parent, child) => {
    const path = relative(parent, child);
    return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith('..' + sep));
  };
  return inside(a, b) || inside(b, a);
}

// Reject links and junctions in every existing directory component.
export async function assertDirectory(path) {
  const root = parse(path).root;
  let current = root;
  const parts = relative(root, path).split(sep).filter(Boolean);
  for (const part of parts) {
    current = join(current, part);
    const info = await lstat(current);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Directory contains a link or non-directory.');
  }
  const info = await lstat(root);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Invalid filesystem root.');
}

export function validateRelativePath(path) {
  if (typeof path !== 'string' || path.length < 1 || path.length > 1024) throw new Error('Invalid media path.');
  const parts = path.split('/');
  if (parts.length > MAX_DEPTH || parts.some((part) =>
    !part || part === '.' || part === '..' || /[\\/:\u0000-\u001f\u007f]/u.test(part) ||
    /[. ]$/u.test(part) || RESERVED.test(part))) throw new Error('Invalid media path.');
  return parts;
}

export function filePath(root, path) {
  return join(root, ...validateRelativePath(path));
}

function signature(info) {
  return [info.dev, info.ino, info.size, info.mtimeMs, info.ctimeMs].join(':');
}

export async function scanTree(root) {
  await assertDirectory(root);
  const files = [];
  const directories = [];
  const seen = new Set();
  async function visit(directory, prefix, depth) {
    if (depth > MAX_DEPTH) throw new Error('Media directory is too deep.');
    await assertDirectory(directory);
    const entries = await readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      const path = prefix ? prefix + '/' + entry.name : entry.name;
      validateRelativePath(path);
      const key = path.toLowerCase();
      if (seen.has(key)) throw new Error('Media paths collide across platforms.');
      seen.add(key);
      const full = filePath(root, path);
      const info = await lstat(full);
      if (info.isSymbolicLink()) throw new Error('Media storage contains a symbolic link.');
      if (info.isDirectory()) {
        if (directories.length >= MAX_FILES) throw new Error('Media storage contains too many directories.');
        directories.push(path);
        await visit(full, path, depth + 1);
      }
      else if (info.isFile() && Number.isSafeInteger(info.size)) {
        if (files.length >= MAX_FILES) throw new Error('Media storage contains too many files.');
        files.push({ path, size: info.size, signature: signature(info) });
      } else throw new Error('Media storage contains a special or oversized file.');
    }
  }
  await visit(root, '', 0);
  files.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  directories.sort();
  return { files, directories };
}

async function openRegular(path) {
  await assertDirectory(dirname(path));
  const before = await lstat(path);
  if (!before.isFile() || before.isSymbolicLink()) throw new Error('Expected a regular file.');
  const handle = await open(path, constants.O_RDONLY | NOFOLLOW);
  try {
    const info = await handle.stat();
    if (!info.isFile() || signature(info) !== signature(before)) throw new Error('File changed while opening.');
    return { handle, info };
  } catch (error) {
    await handle.close();
    throw error;
  }
}

// Read through a checked descriptor and create any output exclusively.
export async function transferFile(source, destination, expected) {
  const { handle, info } = await openRegular(source);
  let output;
  try {
    if ((expected.signature && signature(info) !== expected.signature) || info.size !== expected.size) {
      throw new Error('Media changed during recovery operation.');
    }
    if (destination) {
      await assertDirectory(dirname(destination));
      output = await open(destination, 'wx', 0o600);
    }
    const hash = createHash('sha256');
    let size = 0;
    for await (const chunk of handle.createReadStream({ autoClose: false })) {
      size += chunk.length;
      if (size > expected.size) throw new Error('Media changed during recovery operation.');
      hash.update(chunk);
      if (output) {
        let offset = 0;
        while (offset < chunk.length) {
          const written = await output.write(chunk, offset, chunk.length - offset);
          if (!written.bytesWritten) throw new Error('Could not write media file.');
          offset += written.bytesWritten;
        }
      }
    }
    const after = await handle.stat();
    const digest = hash.digest('hex');
    if (size !== expected.size || signature(info) !== signature(after) || (expected.sha256 && digest !== expected.sha256)) {
      throw new Error('Media file changed or its digest does not match.');
    }
    if (output) await output.sync();
    return digest;
  } finally {
    await Promise.all([handle.close(), output?.close()]);
  }
}

export async function createDirectories(root, directories) {
  for (const path of [...directories].sort()) {
    const directory = filePath(root, path);
    await assertDirectory(dirname(directory));
    await mkdir(directory, { mode: 0o700 });
  }
}

export async function writeManifest(root, files, directories) {
  const bytes = Buffer.from(JSON.stringify({ version: 1, files, directories }) + '\n');
  if (bytes.length > MAX_MANIFEST_BYTES) throw new Error('Media manifest is too large.');
  const handle = await open(join(root, 'manifest.json'), 'wx', 0o600);
  try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
  return createHash('sha256').update(bytes).digest('hex');
}

export async function readManifest(root, expectedDigest) {
  if (!DIGEST.test(expectedDigest)) throw new Error('Provide the recorded manifest SHA-256.');
  const { handle, info } = await openRegular(join(root, 'manifest.json'));
  let bytes;
  try {
    if (info.size > MAX_MANIFEST_BYTES) throw new Error('Media manifest is too large.');
    bytes = await handle.readFile();
    if (bytes.length !== info.size || signature(info) !== signature(await handle.stat())) {
      throw new Error('Media manifest changed while reading.');
    }
  } finally { await handle.close(); }
  if (createHash('sha256').update(bytes).digest('hex') !== expectedDigest) throw new Error('Media manifest digest does not match.');
  let value;
  try { value = JSON.parse(bytes.toString('utf8')); } catch { throw new Error('Invalid media manifest.'); }
  if (!value || value.version !== 1 || !Array.isArray(value.files) || value.files.length > MAX_FILES ||
    !Array.isArray(value.directories) || value.directories.length > MAX_FILES) {
    throw new Error('Invalid media manifest.');
  }
  const seen = new Set();
  const directories = new Set();
  for (const path of value.directories) {
    validateRelativePath(path);
    const key = path.toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate media manifest path.');
    seen.add(key);
    directories.add(path);
  }
  const requireParent = (path) => {
    const separator = path.lastIndexOf('/');
    if (separator !== -1 && !directories.has(path.slice(0, separator))) throw new Error('Missing media directory.');
  };
  for (const path of directories) requireParent(path);
  for (const file of value.files) {
    if (!file || !Number.isSafeInteger(file.size) || file.size < 0 || typeof file.sha256 !== 'string' || !DIGEST.test(file.sha256)) {
      throw new Error('Invalid media manifest entry.');
    }
    validateRelativePath(file.path);
    requireParent(file.path);
    const key = file.path.toLowerCase();
    if (seen.has(key)) throw new Error('Duplicate media manifest path.');
    seen.add(key);
  }
  return { files: value.files, directories: value.directories };
}

export async function createDestination(path) {
  if (basename(path) === '' || path === parse(path).root) throw new Error('Invalid destination directory.');
  await assertDirectory(dirname(path));
  await mkdir(path, { mode: 0o700 });
}
