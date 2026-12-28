import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

const options = new Map([
  ['sslmode', 'PGSSLMODE'], ['sslrootcert', 'PGSSLROOTCERT'],
  ['sslcert', 'PGSSLCERT'], ['sslkey', 'PGSSLKEY'], ['connect_timeout', 'PGCONNECT_TIMEOUT'],
]);

export function databaseConnection(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Set a valid PostgreSQL connection URL.'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname || !url.username ||
      !url.pathname.slice(1) || url.hash) throw new Error('Set a PostgreSQL URL with a host, user and database.');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) =>
    !/^PG[A-Z_]/i.test(key) && !['DATABASE_URL', 'RESTORE_DATABASE_URL'].includes(key.toUpperCase())));
  let database;
  try {
    database = decodeURIComponent(url.pathname.slice(1));
    env.PGUSER = decodeURIComponent(url.username);
    if (url.password) env.PGPASSWORD = decodeURIComponent(url.password);
  } catch { throw new Error('The PostgreSQL URL contains invalid encoding.'); }
  if (!database || database.includes('/') || database.includes('\0')) throw new Error('Invalid database name.');
  env.PGHOST = url.hostname.replace(/^\[|\]$/g, '');
  env.PGPORT = url.port || '5432';
  env.PGDATABASE = database;
  env.PGCONNECT_TIMEOUT = '5';
  const seen = new Set();
  for (const [key, val] of url.searchParams) {
    const target = options.get(key);
    if (!target || seen.has(key) || !val) throw new Error('Unsupported or repeated PostgreSQL URL option.');
    seen.add(key);
    env[target] = val;
  }
  if (Object.values(env).some((value) => typeof value === 'string' && value.includes('\0'))) {
    throw new Error('The PostgreSQL environment contains an invalid value.');
  }
  return { database, env };
}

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

export function runPostgres(program, args, env, capture = false, timeoutMs = 1_800_000) {
  return new Promise((resolve, reject) => {
    const child = spawn(program, args, {
      env, shell: false, windowsHide: true, stdio: ['ignore', capture ? 'pipe' : 'ignore', 'ignore'],
    });
    let output = '';
    let tooLarge = false;
    const timer = setTimeout(() => child.kill(), timeoutMs);
    timer.unref();
    if (capture) child.stdout.on('data', (chunk) => {
      output += chunk.toString('utf8');
      if (output.length > 65_536) { tooLarge = true; child.kill(); }
    });
    child.once('error', () => { clearTimeout(timer); reject(new Error('Could not start ' + program + '.')); });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (code !== 0 || tooLarge) reject(new Error(program + ' failed or timed out.'));
      else resolve(output);
    });
  });
}

export async function sha256(path) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(path)) hash.update(chunk);
  return hash.digest('hex');
}
