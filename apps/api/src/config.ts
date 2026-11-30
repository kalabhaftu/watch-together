export function apiPort(value: string | undefined): number {
  if (value === undefined) return 3001;
  if (!/^[0-9]+$/.test(value)) throw new Error('API_PORT must be an integer between 1 and 65535');
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('API_PORT must be an integer between 1 and 65535');
  }
  return port;
}

export function databaseUrl(value: string | undefined): string | null {
  if (value === undefined || value.trim() === '') return null;
  const connectionString = value.trim();

  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL');
  }

  if (!['postgres:', 'postgresql:'].includes(parsed.protocol) || !parsed.hostname) {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL');
  }
  return connectionString;
}
