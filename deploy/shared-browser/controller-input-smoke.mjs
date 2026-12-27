import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { requireRoomDeletionRoute } from './room-cleanup-preflight.mjs';

// Authorized staging only. Node 22+ and an installed Chromium executable are required.
const web = new URL(process.env.WEB_ORIGIN);
const api = new URL(process.env.API_ORIGIN);
const executable = process.env.BROWSER_EXECUTABLE;
const proxy = process.env.BROWSER_PROXY;
if (web.protocol !== 'https:' || api.protocol !== 'https:' || web.hostname !== api.hostname ||
    web.pathname !== '/' || api.pathname !== '/' || web.username || web.password || api.username || api.password ||
    web.search || api.search || web.hash || api.hash || !executable ||
    (proxy && !/^http:\/\/127\.0\.0\.1:\d+$/.test(proxy))) {
  throw new Error('Set matching trusted HTTPS origins and BROWSER_EXECUTABLE. A proxy must be loopback HTTP.');
}

// Node's fetch does not inherit Chromium's proxy setting automatically.
if (proxy && process.env.WATCH_DIAGNOSTIC_PROXY_CHILD !== '1') {
  if (!process.allowedNodeEnvironmentFlags.has('--use-env-proxy')) {
    throw new Error('This Node version does not support the environment proxy for staging requests.');
  }
  const result = spawnSync(process.execPath, ['--use-env-proxy', ...process.argv.slice(1)], {
    stdio: 'inherit', env: {
      ...process.env, WATCH_DIAGNOSTIC_PROXY_CHILD: '1',
      HTTPS_PROXY: proxy, HTTP_PROXY: proxy, ALL_PROXY: proxy,
      https_proxy: proxy, http_proxy: proxy, all_proxy: proxy,
      NO_PROXY: 'localhost,127.0.0.1', no_proxy: 'localhost,127.0.0.1',
    },
  });
  if (result.error) throw result.error;
  process.exit(result.status ?? 1);
}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const owner = { cookies: new Map() };
const member = { cookies: new Map() };
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let roomId, sessionId;

function identifier(value) {
  if (typeof value !== 'string' || !uuid.test(value)) throw new Error('Invalid staging identifier.');
  return value;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function request(actor, path, method = 'GET', body, expected = [200, 201, 204]) {
  const cookies = [...actor.cookies].filter(([, c]) =>
    path === c.path || path.startsWith(c.path.endsWith('/') ? c.path : c.path + '/'))
    .map(([name, c]) => name + '=' + c.value).join('; ');
  let response;
  try {
    response = await fetch(new URL(path, api), {
      method, redirect: 'error', signal: AbortSignal.timeout(75_000),
      headers: { Origin: web.origin, ...(cookies ? { Cookie: cookies } : {}),
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch { throw new Error('Staging API request failed.'); }
  for (const cookie of response.headers.getSetCookie()) {
    const [pair, ...attributes] = cookie.split(';');
    const split = pair.indexOf('=');
    const path = attributes.map((part) => part.trim()).find((part) => /^path=/i.test(part))?.slice(5) || '/';
    if (split > 0) actor.cookies.set(pair.slice(0, split), { value: pair.slice(split + 1), path });
  }
  if (!expected.includes(response.status)) throw new Error('Staging API returned HTTP ' + response.status + '.');
  if (!response.ok || response.status === 204) return null;
  try { return await response.json(); }
  catch { throw new Error('Staging API returned an invalid response.'); }
}

const sessionPath = () => '/rooms/' + roomId + '/shared-browser/session';
const controlPath = () => sessionPath() + '/' + sessionId + '/controller';

async function guest(actor) {
  const user = (await request(actor, '/auth/guest', 'POST')).user;
  assert(user?.isGuest === true, 'A disposable guest was not created.');
  actor.id = identifier(user.id);
}

async function openMemberBrowser() {
  const profile = await mkdtemp(join(tmpdir(), 'watch-controller-smoke-'));
  const browser = spawn(executable, [
    '--headless=new', '--disable-gpu', '--disable-extensions', '--no-first-run',
    '--no-default-browser-check', '--disable-background-networking', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, ...(proxy ? ['--proxy-server=' + proxy] : []), 'about:blank',
  ], { stdio: 'ignore', detached: process.platform !== 'win32' });
  browser.on('error', () => {});
  let socket;
  const close = async () => {
    if (socket?.readyState === WebSocket.OPEN && browser.exitCode === null) {
      try { socket.send(JSON.stringify({ id: 0, method: 'Browser.close' })); } catch {}
      for (let i = 0; i < 20 && browser.exitCode === null; i++) await sleep(250);
    }
    socket?.close();
    if (browser.pid && browser.exitCode === null) {
      if (process.platform === 'win32') {
        try { execFileSync('taskkill', ['/PID', String(browser.pid), '/T', '/F'], { stdio: 'ignore' }); } catch {}
      } else {
        try { process.kill(-browser.pid, 'SIGTERM'); } catch {}
        for (let i = 0; i < 12 && browser.exitCode === null; i++) await sleep(250);
        if (browser.exitCode === null) {
          try { process.kill(-browser.pid, 'SIGKILL'); } catch {}
        }
      }
    }
    if (resolve(profile).startsWith(resolve(tmpdir()) + sep + 'watch-controller-smoke-')) {
      await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
    }
  };
  try {
    let port;
    for (let i = 0; i < 100; i++) {
      try { port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0]); } catch {}
      if (port || browser.exitCode !== null) break;
      await sleep(200);
    }
    assert(port, 'Browser debugging did not start.');
    const targets = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    const target = targets.find((item) => item.type === 'page');
    assert(target, 'Browser page unavailable.');
    socket = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = fail; });
    let sequence = 0;
    const pending = new Map();
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.error) entry.fail(new Error('Browser protocol command failed.'));
      else entry.ok(message.result);
    };
    const send = (method, params = {}) => new Promise((ok, fail) => {
      const id = ++sequence;
      const timer = setTimeout(() => { pending.delete(id); fail(new Error('Browser command timed out.')); }, 20_000);
      pending.set(id, { ok, fail, timer });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
      const result = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      assert(!result.exceptionDetails, 'Browser evaluation failed.');
      return result.result.value;
    };
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.__watchPeers = [];
      const Native = window.RTCPeerConnection;
      if (Native) window.RTCPeerConnection = class extends Native {
        constructor(...args) { super(...args); window.__watchPeers.push(this); }
      };
    ` });
    for (const [name, cookie] of member.cookies) {
      const result = await send('Network.setCookie', {
        name, value: cookie.value, url: web.origin + '/', path: cookie.path, secure: true, httpOnly: true,
      });
      assert(result.success, 'Browser session cookie could not be set.');
    }
    const navigation = await send('Page.navigate', { url: web.origin + '/rooms/' + roomId });
    if (navigation.errorText) {
      const code = /^net::ERR_[A-Z_]+$/u.test(navigation.errorText) ? navigation.errorText : 'unknown';
      throw new Error('Browser room navigation failed (' + code + ').');
    }
    return { send, evaluate, close };
  } catch (error) { await close(); throw error; }
}

async function waitFor(browser, expression, label, timeout = 120_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try { const value = await browser.evaluate(expression); if (value) return value; } catch {}
    await sleep(1000);
  }
  throw new Error(label + ' did not become ready.');
}

async function click(browser, selector, label = null) {
  await waitFor(browser, `(() => {
    const el = [...document.querySelectorAll(${JSON.stringify(selector)})].find(node =>
      !node.disabled && (${JSON.stringify(label)} === null || node.textContent.trim() === ${JSON.stringify(label)}) &&
      node.getClientRects().length);
    if (!el) return false;
    if (el instanceof HTMLInputElement) { el.focus(); return document.activeElement === el; }
    el.click();
    return true;
  })()`, label || selector);
}

const panel = 'section[aria-label="Virtual browser"]';
const videoExpression = `(() => {
  const v = document.querySelector('${panel} video');
  return !!v && v.readyState >= 2 && v.videoWidth > 0 && !v.paused;
})()`;
const navExpression = `!!document.querySelector('${panel} #shared-browser-address')`;

async function frameDifference(browser, baseline = false) {
  return browser.evaluate(`(() => {
    const video = document.querySelector('${panel} video');
    if (!video?.videoWidth || video.paused) return null;
    const canvas = document.createElement('canvas'); canvas.width = 48; canvas.height = 27;
    const ctx = canvas.getContext('2d'); ctx.drawImage(video, 0, 0, 48, 27);
    const pixels = ctx.getImageData(0, 0, 48, 27).data;
    if (${baseline}) { window.__watchBaseline = Array.from(pixels); return true; }
    if (!window.__watchBaseline) return null;
    let diff = 0;
    for (let i = 0; i < pixels.length; i++) if (i % 4 !== 3) diff += Math.abs(pixels[i] - window.__watchBaseline[i]);
    return diff / (48 * 27 * 3);
  })()`);
}

async function cleanup() {
  if (roomId && owner.id) {
    try {
      const detail = (await request(owner, '/rooms/' + roomId)).room;
      const rooms = (await request(owner, '/rooms')).rooms;
      const allowed = new Set([owner.id, member.id].filter(Boolean));
      assert(detail.ownerId === owner.id && detail.members.every((m) => allowed.has(m.userId)) &&
        rooms.length === 1 && rooms[0].id === roomId, 'Room cleanup guard failed.');
      const active = (await request(owner, sessionPath())).session;
      if (active) {
        assert(active.roomId === roomId, 'Session cleanup guard failed.');
        await request(owner, sessionPath() + '/' + identifier(active.id), 'DELETE');
      }
      assert((await request(owner, sessionPath())).session === null, 'Session stop was not confirmed.');
      if (member.id && detail.members.some((m) => m.userId === member.id)) {
        await request(owner, '/rooms/' + roomId + '/members/' + member.id, 'DELETE');
      }
      const sole = (await request(owner, '/rooms/' + roomId)).room;
      assert(sole.ownerId === owner.id && sole.members.length === 1 && sole.members[0].userId === owner.id,
        'Sole-owner cleanup guard failed.');
      await request(owner, '/rooms/' + roomId, 'DELETE', { confirmation: 'DELETE' }, [200, 204]);
      assert((await request(owner, '/rooms')).rooms.length === 0, 'Room deletion was not confirmed.');
    } catch (error) {
      console.error('Disposable room or session cleanup failed for', roomId, '-', error.message);
      process.exitCode = 1;
      return;
    }
  }
  for (const actor of [member, owner]) {
    if (!actor.id) continue;
    try {
      const rooms = (await request(actor, '/rooms')).rooms;
      assert(rooms.length === 0 || (actor === owner && rooms.length === 1 && rooms[0].id === roomId),
        'Guest cleanup guard failed.');
      await request(actor, '/auth/guest', 'DELETE', { accountId: actor.id });
    } catch { console.error('Disposable guest cleanup failed for', actor.id); process.exitCode = 1; }
  }
}

let browser;
try {
  await requireRoomDeletionRoute(api, web);
  await guest(owner);
  await guest(member);
  console.log('Disposable staging guests created.');
  const room = (await request(owner, '/rooms', 'POST', { name: 'Shared browser controller input diagnostic' })).room;
  assert(room.ownerId === owner.id, 'Unexpected room owner.');
  roomId = identifier(room.id);
  const invite = (await request(owner, '/rooms/' + roomId + '/invites', 'POST', {
    expiresInMinutes: 5, maxUses: 1, allowGuests: true,
  })).invite;
  const url = new URL(invite.inviteUrl), fragment = url.hash.slice(1);
  const token = new URLSearchParams(fragment).get('invite') || fragment || url.searchParams.get('token') || '';
  assert(/^[A-Za-z0-9_-]{12,43}$/.test(token), 'Invalid disposable invitation.');
  assert((await request(member, '/rooms/join', 'POST', { token })).room.id === roomId, 'Unexpected joined room.');
  console.log('Disposable room joined.');
  // Load the member's Web UI before starting the worker so its idle timeout cannot
  // expire while the browser downloads the application assets.
  browser = await openMemberBrowser();
  console.log('Member browser opened.');
  await click(browser, 'button[aria-label="Virtual browser"]');
  const started = (await request(owner, sessionPath(), 'PUT', { requestId: randomUUID() })).session;
  assert(started.roomId === roomId && started.status === 'running', 'Browser did not start.');
  sessionId = identifier(started.id);
  await click(browser, panel + ' button', 'Refresh status');
  await click(browser, panel + ' button', 'Join browser');
  await waitFor(browser, videoExpression, 'Member video');
  const media = await waitFor(browser, `(async () => {
    for (const pc of window.__watchPeers || []) {
      const stats = await pc.getStats();
      const rows = [...stats.values()];
      const video = rows.find(s => s.type === 'inbound-rtp' && (s.kind === 'video' || s.mediaType === 'video'));
      if (!video?.framesDecoded) continue;
      const transport = rows.find(s => s.type === 'transport' && s.selectedCandidatePairId);
      const pair = transport && stats.get(transport.selectedCandidatePairId);
      return { framesDecoded: video.framesDecoded, localCandidateType: pair && stats.get(pair.localCandidateId)?.candidateType };
    }
    return null;
  })()`, 'Member WebRTC frames');
  console.log('Member received decoded WebRTC video.');
  assert(!(await browser.evaluate(navExpression)), 'Viewer unexpectedly has navigation controls.');
  const viewed = (await request(member, sessionPath())).session;
  await request(member, controlPath(), 'PUT', { targetUserId: member.id, expectedRevision: viewed.revision }, [403]);
  const assigned = (await request(owner, controlPath(), 'PUT', {
    targetUserId: member.id, expectedRevision: viewed.revision,
  })).session;
  assert(assigned.controllerUserId === member.id, 'Member assignment failed.');
  await click(browser, panel + ' button', 'Refresh status');
  await waitFor(browser, navExpression, 'Assigned member controls');
  // The optional mode checks whether the existing connection recovers after the gateway updates its profile.
  if (process.env.WATCH_CONTROLLER_AUTO_RECONNECT === '1') {
    await sleep(8_000);
  } else {
    await click(browser, panel + ' button', 'Reconnect');
  }
  await waitFor(browser, videoExpression, 'Controller video');
  console.log('Assigned member video is available.');
  assert(await frameDifference(browser, true), 'Video baseline unavailable.');
  await click(browser, '#shared-browser-address');
  await browser.send('Input.insertText', { text: 'https://example.org/' });
  await click(browser, panel + ' button', 'Go');
  const navigation = await waitFor(browser, `(() => {
    const p = document.querySelector('${panel}');
    const alert = p?.querySelector('[role="alert"]');
    if (alert) return 'failed';
    return p?.textContent.includes('Navigation input sent.') ? 'sent' : null;
  })()`, 'Navigation acknowledgement', 30_000);
  assert(navigation === 'sent', 'Navigation was rejected by the Web UI.');
  console.log('Assigned member navigation input confirmed.');
  let difference = 0;
  for (let i = 0; i < 15; i++) { await sleep(1000); difference = Math.max(difference, await frameDifference(browser) || 0); }
  if (process.env.WATCH_CONTROLLER_CAPTURE_FRAME === '1') {
    const data = await browser.evaluate(`(() => {
      const v = document.querySelector('${panel} video'); if (!v?.videoWidth) return null;
      const c = document.createElement('canvas'); c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext('2d').drawImage(v, 0, 0); return c.toDataURL('image/png').split(',')[1];
    })()`);
    assert(data, 'Navigation frame unavailable.');
    const file = join(tmpdir(), 'watch-controller-frame-' + randomUUID() + '.png');
    await writeFile(file, Buffer.from(data, 'base64'), { flag: 'wx' });
    console.log('Optional frame for manual inspection:', file);
  }
  const revoked = (await request(owner, controlPath(), 'PUT', {
    targetUserId: null, expectedRevision: assigned.revision,
  })).session;
  assert(revoked.controllerUserId === null, 'Controller revocation failed.');
  await click(browser, panel + ' button', 'Refresh status');
  await waitFor(browser, `!(${navExpression})`, 'Revoked member controls');
  console.log(JSON.stringify({ media, viewerRestricted: true, assignedMemberSentNavigation: true,
    frameMeanDifference: Number(difference.toFixed(2)), frameChangedHeuristic: difference >= 1,
    revokedControlsHidden: true,
    navigationResult: 'Inspect the optional frame to confirm the destination.' }));
  if (difference < 1) process.exitCode = 1;
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  try { await browser?.close(); } catch { console.error('Browser profile cleanup failed.'); process.exitCode = 1; }
  await cleanup();
}
