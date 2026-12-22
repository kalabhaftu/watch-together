import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';
import { createApp } from './app.js';
import { apiPort } from './config.js';

const envFileCandidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(__dirname, '../../../.env'),
  resolve(__dirname, '../../../../../../.env'),
];
const rootEnvFile = envFileCandidates.find((candidate) => existsSync(candidate));
if (rootEnvFile) loadEnvFile(rootEnvFile);

async function bootstrap(): Promise<void> {
  const port = apiPort(process.env.API_PORT);
  const app = await createApp();
  // Binding loopback by default avoids exposing a development instance to the LAN.
  await app.listen(port, '127.0.0.1');
}

void bootstrap().catch((error: unknown) => {
  console.error('API startup failed:', error instanceof Error ? error.message : 'unknown error');
  process.exitCode = 1;
});
