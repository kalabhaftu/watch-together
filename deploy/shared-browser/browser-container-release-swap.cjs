// Swap a staging browser service while preserving its private container configuration.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const [action, directory, role = 'gateway'] = process.argv.slice(2);
if (!['activate', 'rollback'].includes(action) || !['gateway', 'egress'].includes(role) ||
    !/^\/opt\/watch-release-staging\.[A-Za-z0-9]{8}$/.test(directory ?? '')) {
  throw new Error('Provide an action, staging release directory and browser service role.');
}
const name = `watch-shared-browser-${role}`;
const nextName = `${name}-next-port-32889b7`;
const oldName = `${name}-rollback-port-32889b7`;
const image = `watch-shared-browser-${role}:port-32889b7`;
const marker = 'com.watch.port-release';
const release = '32889b7';
const stateFile = path.join(directory, `${role}-swap.json`);

function request(method, endpoint, body) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : undefined;
    const req = http.request({
      socketPath: '/run/user/997/docker.sock', method, path: endpoint,
      headers: data ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : {},
    }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString();
        if (res.statusCode < 200 || res.statusCode >= 300) {
          reject(new Error(`Docker ${method} failed with status ${res.statusCode}`));
          return;
        }
        try { resolve(text ? JSON.parse(text) : null); }
        catch { reject(new Error('Invalid Docker response')); }
      });
    });
    req.on('error', reject);
    req.end(data);
  });
}

const inspect = (id) => request('GET', `/containers/${encodeURIComponent(id)}/json`);
const actionOn = (id, action, query = '') => request('POST', `/containers/${encodeURIComponent(id)}/${action}${query}`);
const rename = (id, target) => actionOn(id, 'rename', `?name=${encodeURIComponent(target)}`);
const wait = () => new Promise((resolve) => setTimeout(resolve, 1_000));

async function rollback() {
  if (!fs.existsSync(stateFile)) return;
  const { oldId, newId } = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  const candidate = await inspect(newId).catch(() => null);
  if (candidate) {
    if (candidate.Config.Labels?.[marker] !== release) throw new Error('Candidate ownership mismatch');
    if (candidate.State.Running) await actionOn(newId, 'stop', '?t=20');
    await request('DELETE', `/containers/${encodeURIComponent(newId)}`);
  }
  const previous = await inspect(oldId);
  if (previous.Name !== `/${name}`) await rename(oldId, name);
  if (!previous.State.Running) await actionOn(oldId, 'start');
  console.log(`Previous ${role} restored.`);
}

async function activate() {
  if (fs.existsSync(stateFile)) throw new Error('A swap record already exists');
  const previous = await inspect(name);
  if (!previous.State.Running || previous.State.Health?.Status !== 'healthy' || previous.Config.Labels?.[marker]) {
    throw new Error('The current service is not an eligible healthy baseline');
  }
  const networks = Object.entries(previous.NetworkSettings.Networks);
  const expectedNetwork = role === 'gateway' ? 'watch-sb-control' : 'watch-sb-outbound';
  if (networks.length !== 1 || networks[0][0] !== expectedNetwork || networks[0][1].IPAMConfig) {
    throw new Error('Unexpected service network configuration');
  }
  const [network, endpoint] = networks[0];
  const aliases = (endpoint.Aliases ?? []).filter((alias) => alias !== name && alias !== previous.Id && alias !== previous.Id.slice(0, 12));
  const config = {
    ...previous.Config, Image: image,
    Labels: { ...previous.Config.Labels, [marker]: release },
    HostConfig: previous.HostConfig,
    NetworkingConfig: { EndpointsConfig: { [network]: { Aliases: aliases } } },
  };
  if (config.Hostname === previous.Id.slice(0, 12)) delete config.Hostname;
  const created = await request('POST', `/containers/create?name=${nextName}`, config);
  try {
    fs.writeFileSync(stateFile, JSON.stringify({ oldId: previous.Id, newId: created.Id }), { flag: 'wx', mode: 0o600 });
  } catch (error) {
    await request('DELETE', `/containers/${created.Id}`).catch(() => {});
    throw error;
  }
  try {
    await actionOn(previous.Id, 'stop', '?t=20');
    await rename(previous.Id, oldName);
    await rename(created.Id, name);
    await actionOn(created.Id, 'start');
    for (let i = 0; i < 75; i++) {
      const current = await inspect(created.Id);
      if (current.State.Health?.Status === 'healthy') { console.log(`${role} release healthy.`); return; }
      if (!current.State.Running) break;
      await wait();
    }
    throw new Error('Service did not become healthy');
  } catch (error) {
    await rollback();
    throw error;
  }
}

(action === 'activate' ? activate() : rollback()).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
