import { execFile } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { promisify } from 'node:util';
import { readBootstrapPrivateFile } from './cloud-bootstrap-files.js';

const execute = promisify(execFile);
const CONFIG = '/etc/watch-shared-browser/sidecar.json';
const TOKEN = '/etc/watch-shared-browser/remote/neko-proxy.token';
const NAME = 'watch-remote-neko-sidecar';

/** Start the isolated, token-protected Neko adapter on the rootless Docker host. */
export async function startCloudWorkerSidecar(sessionId: string): Promise<void> {
  const raw: unknown = JSON.parse((await readBootstrapPrivateFile(CONFIG, 4096)).toString('utf8'));
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid sidecar configuration.');
  const config = raw as Record<string, unknown>;
  if (Object.keys(config).length !== 2 || typeof config.image !== 'string' ||
      !/^[a-z0-9][a-z0-9./:_-]*@sha256:[0-9a-f]{64}$/u.test(config.image) ||
      typeof config.ingressNetwork !== 'string' || !/^[a-z][a-z0-9-]{0,62}$/u.test(config.ingressNetwork) ||
      !/^[0-9a-f-]{36}$/u.test(sessionId) || !process.getuid) throw new Error('Invalid sidecar configuration.');
  const env = { ...process.env, DOCKER_HOST: 'unix:///run/user/' + process.getuid() + '/docker.sock' };
  const docker = (args: string[], timeout = 15_000) => execute('docker', args, { env, timeout, maxBuffer: 16_384 });
  // Root in the rootless user namespace maps to the unprivileged service user.
  // No capabilities are retained and the sole bind is the private token.
  const health = 'node -e "fetch(\'http://127.0.0.1:3182/health/live\').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"';
  await docker(['run', '--detach', '--pull=never', '--name', NAME, '--network', config.ingressNetwork,
    '--publish', '127.0.0.1:3181:3182', '--read-only', '--cap-drop', 'ALL', '--security-opt', 'no-new-privileges',
    '--user', '0:0', '--label', 'com.watch.shared-browser.managed=trusted-v1',
    '--label', 'com.watch.shared-browser.trusted-role=gateway',
    '--label', 'com.watch.shared-browser.gateway-contract=session-network-neko-alias-v1',
    '--env', 'SHARED_BROWSER_REMOTE_SIDECAR_SESSION_ID=' + sessionId,
    '--env', 'SHARED_BROWSER_REMOTE_SIDECAR_TOKEN_FILE=/run/secrets/neko-proxy.token',
    '--mount', 'type=bind,source=' + TOKEN + ',target=/run/secrets/neko-proxy.token,readonly',
    '--health-cmd', health, '--health-interval', '2s', '--health-timeout', '3s', '--health-retries', '5',
    config.image, 'node', 'dist/apps/shared-browser-gateway/src/remote-neko-sidecar.js']);
  try {
    const deadline = Date.now() + 45_000;
    while (Date.now() < deadline) {
      const { stdout } = await docker(['inspect', '--format', '{{.State.Health.Status}}', NAME]);
      if (stdout.trim() === 'healthy') return;
      if (stdout.trim() === 'unhealthy') break;
      await delay(1000);
    }
    throw new Error('Sidecar did not become healthy.');
  } catch (error) {
    await docker(['rm', '--force', NAME]).catch(() => undefined);
    throw error;
  }
}
