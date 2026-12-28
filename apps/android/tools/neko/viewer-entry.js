import { NekoClient, WebRTCTransport } from '@m1k1o/neko';
import { watchMediaProgress } from './media-progress.js';

// This entry is bundled locally for the Android WebView. The gateway cookie
// remains HttpOnly and is supplied by Android's cookie manager.
const config = window.watchNekoConfig;
const nekoTransport = new WebRTCTransport({ iceTransportPolicy: 'relay' });
// The SDK drops input before its data channel opens.
let inputChannel = null;
const bindInput = nekoTransport.input.bind.bind(nekoTransport.input);
nekoTransport.input.bind = channel => { inputChannel = channel; bindInput(channel); };
const client = new NekoClient({
  autologin: false, autoconnect: false, autoplay: true, clipboard: false,
  transport: nekoTransport,
});
const frame = document.getElementById('screen');
const input = document.getElementById('text-entry');
let authorized = false;
let requested = false;
let transport = 'disconnected';
let disposed = false;
let detach;
let video;
let audioFailure = false;
let mediaStatus = 'waiting';
let pressed = new Set();
const navigationKeys = new Set();
let pointer = null;
let buttonDown = false;
let navigating = false;
const keyMap = {
  Backspace: 0xff08, Tab: 0xff09, Enter: 0xff0d, Escape: 0xff1b,
  Home: 0xff50, ArrowLeft: 0xff51, ArrowUp: 0xff52, ArrowRight: 0xff53,
  ArrowDown: 0xff54, PageUp: 0xff55, PageDown: 0xff56, End: 0xff57,
  Insert: 0xff63, Delete: 0xffff, Shift: 0xffe1, Control: 0xffe3,
  Alt: 0xffe9, Meta: 0xffeb, ' ': 0x20,
};
function keysym(key) {
  if (Object.hasOwn(keyMap, key)) return keyMap[key];
  const f = /^F([1-9]|1[0-2])$/.exec(key);
  if (f) return 0xffbd + Number(f[1]);
  if ([...key].length !== 1) return null;
  const cp = key.codePointAt(0);
  return cp <= 0xff ? cp : (0x01000000 | cp);
}
function canInput() {
  return !disposed && authorized && mediaStatus === 'playing' && transport === 'connected' &&
    inputChannel?.readyState === 'open' && client.connected && client.controlling && client.session?.profile.can_host === true &&
    !client.state.control.locked;
}
function releaseInputs() {
  if (client.connected && client.controlling && transport === 'connected') {
    for (const key of pressed) client.input.key(key, false);
    for (const key of navigationKeys) client.input.key(key, false);
    if (buttonDown) client.input.button(1, false);
  }
  pressed.clear(); navigationKeys.clear(); buttonDown = false; pointer = null;
}
function synchronize() {
  if (disposed) return;
  const eligible = authorized && client.connected && transport === 'connected' &&
    client.session?.profile.can_host === true && !client.state.control.locked;
  if (!eligible && client.controlling) {
    releaseInputs();
    client.release();
  }
  if (!eligible || client.state.control.host_id !== null) requested = false;
  else if (!requested) { requested = true; client.request(); }
}
function report() {
  const status = client.connected && transport === 'connected' ? 'connected' :
    client.state.connection.status === 'disconnected' ? 'disconnected' : 'connecting';
  window.WatchNekoHost?.status(status);
  synchronize();
}
function point(event) {
  const r = frame.getBoundingClientRect();
  const { width, height } = client.state.screen.size;
  if (!r.width || !r.height || !width || !height) return false;
  const scale = Math.min(r.width / width, r.height / height);
  const x = (event.clientX - r.left - (r.width - width * scale) / 2) / scale;
  const y = (event.clientY - r.top - (r.height - height * scale) / 2) / scale;
  if (x < 0 || y < 0 || x >= width || y >= height) return false;
  client.input.move(Math.round(x), Math.round(y));
  return true;
}
window.watchNekoSetControl = value => {
  if (!value) releaseInputs();
  authorized = value === true;
  if (!authorized) { input.blur(); requested = false; }
  synchronize();
};
window.watchNekoText = () => { if (canInput()) input.focus(); };
const shiftedKeys = {
  '~': '`', '!': '1', '@': '2', '#': '3', '$': '4', '%': '5', '^': '6', '&': '7',
  '*': '8', '(': '9', ')': '0', '_': '-', '+': '=', '{': '[', '}': ']', '|': '\\',
  ':': ';', '"': "'", '<': ',', '>': '.', '?': '/',
};
const pause = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds));
async function remoteChord(keys) {
  const held = [];
  try {
    for (const key of keys) {
      if (!canInput()) throw new Error('Control unavailable');
      client.input.key(key, true);
      navigationKeys.add(key);
      held.push(key);
      if (held.length < keys.length) await pause(20);
    }
    await pause(45);
  } finally {
    for (const key of held.reverse()) {
      if (navigationKeys.delete(key) && client.connected && client.controlling && transport === 'connected') client.input.key(key, false);
    }
  }
}
function remoteAddress(value) {
  if (typeof value !== 'string' || value.length > 2048 || !/^https?:\/\//i.test(value) ||
      /[^\x21-\x7e]/.test(value) || /^https?:\/\/[^/?#]*@/i.test(value)) return null;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol) && url.hostname && !url.username && !url.password && !url.port &&
      url.href.length <= 2048 ? url.href : null;
  } catch { return null; }
}
window.watchNekoNavigate = async (sequence, action, value) => {
  if (navigating || !authorized || disposed) {
    window.WatchNekoHost?.navigationStatus(sequence, 'failed');
    return;
  }
  navigating = true;
  try {
    const deadline = Date.now() + 8000;
    while (!canInput()) {
      if (disposed || !authorized || Date.now() >= deadline) throw new Error('Control unavailable');
      await pause(100);
    }
    if (action === 'back') await remoteChord([0xffe9, 0xff51]);
    else if (action === 'forward') await remoteChord([0xffe9, 0xff53]);
    else if (action === 'refresh') await remoteChord([0xffe3, 0x72]);
    else if (action === 'address') {
      const address = remoteAddress(value);
      if (!address) throw new Error('Invalid address');
      await remoteChord([0xffe3, 0x6c]);
      await pause(1500);
      for (const ch of address) {
        if (/^[A-Z]$/.test(ch)) await remoteChord([0xffe1, ch.toLowerCase().charCodeAt(0)]);
        else if (Object.hasOwn(shiftedKeys, ch)) await remoteChord([0xffe1, shiftedKeys[ch].charCodeAt(0)]);
        else await remoteChord([ch.charCodeAt(0)]);
        await pause(45);
      }
      await remoteChord([0xff0d]);
    } else throw new Error('Unknown action');
    window.WatchNekoHost?.navigationStatus(sequence, 'sent');
  } catch {
    window.WatchNekoHost?.navigationStatus(sequence, 'failed');
  } finally { navigating = false; }
};
function reportAudio() {
  window.WatchNekoHost?.audioStatus(audioFailure ? 'blocked' :
    !video ? 'unavailable' : video.muted || video.volume === 0 ? 'muted' : 'audible');
}
window.watchNekoSetMuted = async muted => {
  if (disposed || !video) { reportAudio(); return; }
  audioFailure = false;
  try {
    if (muted) client.mute();
    else {
      if (video.volume === 0) client.setVolume(1);
      client.unmute();
      if (video.paused) await client.play();
      if (video.muted || video.volume === 0) throw new Error('Audio blocked');
    }
  } catch {
    audioFailure = !muted;
    client.mute();
  }
  reportAudio();
};
window.watchNekoDispose = () => {
  if (disposed) return;
  releaseInputs();
  disposed = true;
  clearInterval(timer);
  unsubscribe(); stopTransport(); stopTransportError(); media.dispose();
  client.disconnect(); detach?.();
};
frame.addEventListener('pointerdown', e => {
  if (!canInput() || pointer !== null || !point(e)) return;
  e.preventDefault(); pointer = e.pointerId;
  frame.setPointerCapture(e.pointerId);
  client.input.button(1, true); buttonDown = true;
});
frame.addEventListener('pointermove', e => {
  if (canInput() && (pointer === e.pointerId || e.pointerType === 'mouse')) point(e);
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  frame.addEventListener(name, e => {
    if (pointer === e.pointerId) { releaseInputs(); }
  });
}
frame.addEventListener('contextmenu', e => e.preventDefault());
frame.addEventListener('wheel', e => {
  if (!canInput()) return;
  e.preventDefault();
  if (point(e)) client.input.scroll(Math.max(-100, Math.min(100, e.deltaX)), Math.max(-100, Math.min(100, e.deltaY)), e.ctrlKey);
}, { passive: false });
document.addEventListener('keydown', e => {
  const key = keysym(e.key);
  if (!canInput() || key === null) return;
  e.preventDefault();
  if (!pressed.has(key)) { pressed.add(key); client.input.key(key, true); }
});
document.addEventListener('keyup', e => {
  const key = keysym(e.key);
  if (key === null || !pressed.has(key)) return;
  e.preventDefault(); pressed.delete(key);
  if (canInput()) client.input.key(key, false);
});
// Android IMEs may commit text without key events. The hidden input is cleared
// after each committed insertion to keep composition and repeated text usable.
input.addEventListener('input', e => {
  if (e.isComposing) return;
  const text = input.value;
  input.value = '';
  if (!canInput()) return;
  for (const ch of text) {
    const key = keysym(ch);
    if (key !== null) { client.input.key(key, true); client.input.key(key, false); }
  }
});
window.addEventListener('blur', releaseInputs);
document.addEventListener('visibilitychange', () => { if (document.hidden) releaseInputs(); });
client.setUrl(config.gatewayUrl);
detach = client.transport.attach(frame);
video = frame.querySelector('video');
if (video) {
  video.style.objectFit = 'contain';
  video.muted = true;
  video.addEventListener('volumechange', reportAudio);
  const play = () => { if (video.srcObject && video.paused) void client.play().catch(() => {}); };
  video.addEventListener('loadedmetadata', play);
  video.addEventListener('loadeddata', play);
}
reportAudio();
const media = watchMediaProgress(video, () => transport, status => {
  mediaStatus = status;
  if (status !== 'playing') releaseInputs();
  window.WatchNekoHost?.mediaStatus(status);
});
const stopTransport = client.transport.on('state', state => { transport = state.status; media.transportChanged(); report(); });
const stopTransportError = client.transport.on('error', () => media.transportFailed());
const unsubscribe = client.store.subscribe(report);
const timer = setInterval(synchronize, 500);
void client.authenticate().then(() => { if (!disposed) client.connect(); }).catch(() => {
  window.WatchNekoHost?.status('disconnected');
});
