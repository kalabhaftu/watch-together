import { DockerEngineClient } from './docker-engine-client.js';
import { isContainerId, isRecord, workerUnavailable } from './docker-worker-config.js';
import { WorkerStartError } from './worker-start-error.js';

const API = '/v1.45';

// The pinned Neko Chromium profile is ephemeral. Check the actual profile,
// rather than assuming that a managed policy completed its asynchronous installs.
// This establishes file presence only. It does not prove the extensions are
// enabled or that their filtering rules are active.
const CHECK_PROFILE = `
set -eu
for extension in ddkjiahejlhfcafbddmgiahcphecmpfh mnjggcdmjocbbbhaepdhchncahnbgone; do
  found=0
  for manifest in /home/neko/.config/chromium/Default/Extensions/"$extension"/*/manifest.json; do
    if [ -f "$manifest" ] && [ -s "$manifest" ]; then found=1; break; fi
  done
  [ "$found" = 1 ] || exit 1
done
`;

/** Check required extension files without exposing browser data or exec output. */
export async function hasRequiredBrowserExtensions(docker: DockerEngineClient, containerId: string): Promise<boolean> {
  if (!isContainerId(containerId)) throw workerUnavailable();
  const created = await docker.request('POST', `${API}/containers/${containerId}/exec`, {
    AttachStdout: false,
    AttachStderr: false,
    Tty: false,
    User: '1000:1000',
    Cmd: ['/bin/sh', '-c', CHECK_PROFILE],
  });
  if (created.status !== 201 || !isRecord(created.body) || !isContainerId(created.body.Id)) {
    throw new WorkerStartError('health', created.status);
  }
  const id = created.body.Id;
  const started = await docker.request('POST', `${API}/exec/${id}/start`, { Detach: true, Tty: false });
  if (started.status !== 200) throw new WorkerStartError('health', started.status);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const inspected = await docker.request('GET', `${API}/exec/${id}/json`);
    if (inspected.status !== 200 || !isRecord(inspected.body) || typeof inspected.body.Running !== 'boolean') {
      throw new WorkerStartError('health', inspected.status);
    }
    if (!inspected.body.Running) return inspected.body.ExitCode === 0;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  return false;
}
