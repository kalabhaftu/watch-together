import { spawn, execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';

// Run only against an authorized staging host. No credentials are written to disk.
const web = new URL(process.env.WEB_ORIGIN);
const api = new URL(process.env.API_ORIGIN);
const executable = process.env.BROWSER_EXECUTABLE;
if (web.protocol !== 'https:' || api.protocol !== 'https:' || web.hostname !== api.hostname ||
    web.pathname !== '/' || api.pathname !== '/' || web.username || api.username ||
    web.search || api.search || web.hash || api.hash || !executable) {
  throw new Error('Set HTTPS WEB_ORIGIN and API_ORIGIN on the same host, and BROWSER_EXECUTABLE.');
}
const webRequire = createRequire(resolve('apps/web/package.json'));
const typescript = webRequire('typescript');
const sdkDirectory = dirname(webRequire.resolve('@m1k1o/neko'));
const sdkRequire = createRequire(join(sdkDirectory, 'index.js'));
const zustandDirectory = dirname(sdkRequire.resolve('zustand/vanilla'));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const cookies = new Map();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let guestId, roomId, sessionId, browser, profile, socket;

function identifier(value) {
  if (typeof value !== 'string' || !uuid.test(value)) throw new Error('Invalid staging identifier.');
  return value;
}

async function request(path, method = 'GET', body) {
  const response = await fetch(new URL(path, api), {
    method, redirect: 'error', signal: AbortSignal.timeout(50_000),
    headers: {
      Origin: web.origin,
      ...(cookies.size ? { Cookie: [...cookies].map(([name, cookie]) => name + '=' + cookie.value).join('; ') } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }).catch((error) => {
    throw new Error('API ' + method + ' request failed (' + (error.cause?.code || error.name) + ').');
  });
  for (const cookie of response.headers.getSetCookie()) {
    const [pair, ...attributes] = cookie.split(';');
    const index = pair.indexOf('=');
    const path = attributes.map((part) => part.trim()).find((part) => /^path=/i.test(part))?.slice(5) || '/';
    if (index > 0) cookies.set(pair.slice(0, index), { value: pair.slice(index + 1), path });
  }
  if (!response.ok) throw Object.assign(new Error('API ' + method + ' returned ' + response.status), { status: response.status });
  return response.status === 204 ? null : response.json();
}

async function connectCdp() {
  let port;
  for (let i = 0; i < 100; i++) {
    try { port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); } catch {}
    if (port) break;
    if (browser.exitCode !== null) throw new Error('Browser exited before debugging became available.');
    await sleep(200);
  }
  if (!port) throw new Error('Browser debugging did not start.');
  const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const target = targets.find((item) => item.type === 'page');
  if (!target) throw new Error('Browser page unavailable.');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
  let sequence = 0;
  const pending = new Map();
  const send = (method, params = {}) => new Promise((ok, fail) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); fail(new Error('Browser command timed out.')); }, 15_000);
    pending.set(id, { resolve: ok, reject: fail, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === 'Fetch.requestPaused') {
      void serveDiagnosticModule(send, message.params);
      return;
    }
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    clearTimeout(entry.timer);
    if (message.error) entry.reject(new Error('Browser protocol command failed.'));
    else entry.resolve(message.result);
  };
  return send;
}

async function serveDiagnosticModule(send, { requestId, request: paused }) {
  try {
    const path = new URL(paused.url).pathname;
    let body;
    let contentType = 'application/javascript';
    if (path === '/__watch_diagnostic') {
      contentType = 'text/html';
      body = Buffer.from(`<!doctype html><meta charset="utf-8">
        <script type="importmap">{"imports":{"zustand/vanilla":"/__watch_modules/vanilla.mjs","zustand/middleware":"/__watch_modules/middleware.mjs"}}</script>
        <script type="module">
          import { mountSharedBrowserNeko } from '/__watch_modules/adapter.js';
          window.__peers = [];
          const Native = window.RTCPeerConnection;
          window.RTCPeerConnection = class extends Native {
            constructor(...args) {
              super(...args);
              window.__peers.push(this);
              this.__iceErrors = [];
              this.addEventListener('icecandidateerror', e => this.__iceErrors.push(e.errorCode));
            }
          };
          window.__start = async (join) => {
            const container = document.createElement('div');
            container.style.cssText = 'width:1280px;height:720px';
            document.body.append(container);
            window.__handle = await mountSharedBrowserNeko({
              container, join, isAuthorizedController: () => true
            });
          };
        </script><body></body>`);
    } else if (path === '/__watch_modules/adapter.js' || path === '/__watch_modules/contract.js') {
      const adapter = path.endsWith('/adapter.js');
      const source = await readFile(adapter
        ? resolve('apps/web/src/app/rooms/[id]/shared-browser-neko-adapter.ts')
        : resolve('packages/contracts/shared-browser.ts'), 'utf8');
      const compiled = typescript.transpileModule(source, {
        compilerOptions: { target: typescript.ScriptTarget.ES2022, module: typescript.ModuleKind.ESNext },
      }).outputText;
      body = Buffer.from(compiled
        .replace(/(['"])\.{2}\/[^'"]+\/shared-browser\1/g, "'/__watch_modules/contract.js'")
        .replace(/(['"])@m1k1o\/neko\1/g, "'/__watch_modules/neko/index.js'"));
    } else if (path.startsWith('/__watch_modules/')) {
      const relative = decodeURIComponent(path.slice('/__watch_modules/'.length));
      const base = relative.startsWith('neko/') ? sdkDirectory : join(zustandDirectory, 'esm');
      const name = relative.startsWith('neko/') ? relative.slice(5) : relative;
      const file = resolve(base, name);
      if (!file.startsWith(resolve(base) + sep)) throw new Error('Invalid module path.');
      body = await readFile(file);
    } else throw new Error('Unexpected diagnostic request.');
    await send('Fetch.fulfillRequest', {
      requestId, responseCode: 200,
      responseHeaders: [{ name: 'Content-Type', value: contentType }],
      body: body.toString('base64'),
    });
  } catch {
    await send('Fetch.failRequest', { requestId, errorReason: 'Failed' }).catch(() => {});
  }
}

async function cleanup() {
  socket?.close();
  if (browser?.pid && browser.exitCode === null) {
    if (process.platform === 'win32') {
      try { execFileSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
    } else browser.kill();
  }
  try {
    await cleanupRemote();
  } finally {
    if (profile && dirname(resolve(profile)) === resolve(tmpdir()) &&
        resolve(profile).startsWith(resolve(tmpdir()) + sep + 'watch-browser-smoke-')) {
      try { await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 }); }
      catch { console.error('Temporary browser profile cleanup failed.'); process.exitCode = 1; }
    }
  }
}

async function cleanupRemote() {
  if (sessionId && roomId) {
    try { await request('/rooms/' + roomId + '/shared-browser/session/' + sessionId, 'DELETE'); }
    catch { console.error('Session cleanup failed for', sessionId); process.exitCode = 1; return; }
  }
  if (roomId && guestId) {
    try {
      const detail = (await request('/rooms/' + roomId)).room;
      const rooms = (await request('/rooms')).rooms;
      if (detail.ownerId !== guestId || detail.members?.length !== 1 ||
          detail.members[0].userId !== guestId || rooms.length !== 1 || rooms[0].id !== roomId) {
        throw new Error('Cleanup guard failed.');
      }
    } catch { console.error('Room cleanup guard failed for', roomId); process.exitCode = 1; return; }
    try { await request('/rooms/' + roomId, 'DELETE', { confirmation: 'DELETE' }); }
    catch (error) {
      if (error.status !== 404) { console.error('Room cleanup failed for', roomId); process.exitCode = 1; return; }
      // Older staging APIs lack room deletion. Clear only our sole-member room.
    }
  }
  if (guestId) {
    try { await request('/auth/guest', 'DELETE', { accountId: guestId }); }
    catch { console.error('Guest cleanup failed for', guestId); process.exitCode = 1; }
  }
}

try {
  const guest = (await request('/auth/guest', 'POST')).user;
  if (guest.isGuest !== true) throw new Error('A disposable guest account was not created.');
  guestId = identifier(guest.id);
  const room = (await request('/rooms', 'POST', { name: 'Shared browser WebRTC diagnostic' })).room;
  if (room.ownerId !== guestId) throw new Error('The disposable room has an unexpected owner.');
  roomId = identifier(room.id);
  const session = (await request('/rooms/' + roomId + '/shared-browser/session', 'PUT', { requestId: randomUUID() })).session;
  if (session.roomId !== roomId) throw new Error('The browser session belongs to another room.');
  sessionId = identifier(session.id);
  const joinResponse = await request('/rooms/' + roomId + '/shared-browser/session/' + sessionId + '/join-credential', 'POST');
  if (!/^\/shared-browser\/[A-Za-z0-9_/-]+$/.test(joinResponse.gatewayPath)) throw new Error('Invalid gateway path.');
  profile = await mkdtemp(join(tmpdir(), 'watch-browser-smoke-'));
  browser = spawn(executable, [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank',
  ], { stdio: 'ignore' });
  browser.on('error', () => { process.exitCode = 1; });
  const cdp = await connectCdp();
  await cdp('Page.enable');
  await cdp('Network.enable');
  await cdp('Fetch.enable', { patterns: [{ urlPattern: web.origin + '/__watch_*' }] });
  for (const [name, cookie] of cookies) {
    const result = await cdp('Network.setCookie', {
      name, value: cookie.value, url: web.origin + '/', path: cookie.path, secure: true, httpOnly: true,
    });
    if (!result.success) throw new Error('Browser could not set the staging session cookie.');
  }
  const navigation = await cdp('Page.navigate', { url: web.origin + '/__watch_diagnostic' });
  if (navigation.errorText) throw new Error('Browser navigation failed: ' + navigation.errorText);
  const evaluate = async (expression) => {
    const result = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error('Browser diagnostic evaluation failed.');
    return result.result.value;
  };
  let ready = false;
  for (let i = 0; i < 30; i++) {
    if (await evaluate('typeof window.__start === "function"')) { ready = true; break; }
    await sleep(500);
  }
  if (!ready) throw new Error('Browser diagnostic module did not load.');
  await evaluate('window.__start(' + JSON.stringify(joinResponse) + ')');
  let report;
  for (let i = 0; i < 45; i++) {
    report = await evaluate(`(async () => {
      const peers = await Promise.all((window.__peers || []).map(async pc => {
        const stats = await pc.getStats().catch(() => new Map());
        const rows = [...stats.values()];
        const video = rows.find(s => s.type === 'inbound-rtp' && s.kind === 'video');
        const transport = rows.find(s => s.type === 'transport' && s.selectedCandidatePairId);
        const pair = transport ? stats.get(transport.selectedCandidatePairId) :
          rows.find(s => s.type === 'candidate-pair' && s.state === 'succeeded' && s.nominated);
        const local = pair && stats.get(pair.localCandidateId);
        const remote = pair && stats.get(pair.remoteCandidateId);
        return { connection: pc.connectionState, ice: pc.iceConnectionState, errors: pc.__iceErrors,
          localType: local?.candidateType, remoteType: remote?.candidateType, protocol: local?.protocol,
          relayProtocol: local?.relayProtocol, bytes: video?.bytesReceived || 0, frames: video?.framesDecoded || 0 };
      }));
      const video = document.querySelector('video');
      return { peers, video: video && { ready: video.readyState, width: video.videoWidth, paused: video.paused } };
    })()`);
    if (report?.video?.width > 0 && report.peers.some((peer) => peer.frames > 0)) break;
    await sleep(1000);
  }
  console.log(JSON.stringify(report));
  if (!report?.video?.width || !report.peers.some((peer) => peer.frames > 0)) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await cleanup();
}

