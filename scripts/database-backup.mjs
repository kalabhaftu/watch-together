import { randomUUID } from 'node:crypto';
import { link, open, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { argumentsFor, databaseConnection, runPostgres, sha256 } from './database-tooling.mjs';

async function main() {
  const args = argumentsFor(process.argv.slice(2), ['--output']);
  const { env } = databaseConnection(process.env.DATABASE_URL);
  const destination = resolve(args['--output']);
  const temporary = destination + '.' + randomUUID() + '.partial';
  const file = await open(temporary, 'wx', 0o600);
  await file.close();
  try {
    await runPostgres('pg_dump', ['--no-password', '--format=custom', '--no-owner', '--no-acl', '--file', temporary], env);
    await runPostgres('pg_restore', ['--list', temporary], env);
    const digest = await sha256(temporary);
    // A hard link publishes the completed file without replacing an existing backup.
    await link(temporary, destination);
    console.log('Backup created: ' + destination);
    console.log('SHA-256: ' + digest);
  } finally {
    await unlink(temporary);
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
