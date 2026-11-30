import { createApp } from './app.js';
import { apiPort } from './config.js';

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
