import { createReadStream, createWriteStream } from 'node:fs';
import { mkdtemp, rmdir, stat, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { argumentsFor, databaseConnection, runPostgres, sha256 } from './database-tooling.mjs';

// Only an empty, explicitly named recovery database may be targeted.
const EMPTY_DATABASE_QUERY = `SELECT current_database() || ':' || (
  (SELECT count(*) FROM pg_namespace WHERE nspname NOT IN ('public', 'pg_catalog', 'information_schema') AND nspname !~ '^pg_') +
  (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public') +
  (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE n.nspname = 'public') +
  (SELECT count(*) FROM pg_type t JOIN pg_namespace n ON n.oid = t.typnamespace WHERE n.nspname = 'public') +
  (SELECT count(*) FROM pg_extension WHERE extname <> 'plpgsql') +
  (SELECT count(*) FROM pg_foreign_server) +
  (SELECT count(*) FROM pg_event_trigger) +
  (SELECT count(*) FROM pg_largeobject_metadata)
)::text`;

async function main() {
  const args = argumentsFor(process.argv.slice(2), ['--archive', '--confirm-database', '--sha256']);
  const target = databaseConnection(process.env.RESTORE_DATABASE_URL);
  const name = args['--confirm-database'];
  if (!/^watch_restore_[a-z0-9_]{1,49}$/.test(name) || target.database !== name) {
    throw new Error('Confirm the exact watch_restore_ database name.');
  }
  if (process.env.DATABASE_URL && databaseConnection(process.env.DATABASE_URL).database === name) {
    throw new Error('The restore database must differ from DATABASE_URL.');
  }
  const expected = args['--sha256'].toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(expected)) throw new Error('Provide the backup SHA-256 digest.');
  const archive = resolve(args['--archive']);
  if (!(await stat(archive)).isFile()) throw new Error('The archive must be a regular file.');

  const directory = await mkdtemp(join(tmpdir(), 'watch-restore-'));
  const copy = join(directory, 'archive.dump');
  try {
    await pipeline(createReadStream(archive), createWriteStream(copy, { flags: 'wx', mode: 0o600 }));
    if (await sha256(copy) !== expected) throw new Error('The archive digest does not match.');
    await runPostgres('pg_restore', ['--list', copy], target.env);
    const identity = await runPostgres('psql', [
      '--no-psqlrc', '--no-password', '--set', 'ON_ERROR_STOP=1', '--tuples-only', '--no-align',
      '--dbname', name, '--command', EMPTY_DATABASE_QUERY,
    ], target.env, true, 30_000);
    if (identity.trim() !== name + ':0') throw new Error('The destination database is not empty or does not match.');
    await runPostgres('pg_restore', [
      '--no-password', '--exit-on-error', '--single-transaction', '--no-owner', '--no-acl', '--dbname', name, copy,
    ], target.env, false, 3_600_000);
    console.log('Restored the verified archive into ' + name + '.');
  } finally {
    await unlink(copy).catch((error) => { if (error.code !== 'ENOENT') throw error; });
    await rmdir(directory);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
