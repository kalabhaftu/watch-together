import { createHash } from 'node:crypto';

const manifest = {
  "manifest_version": 3,
  "name": "Watch browser startup",
  "version": "1.0.0",
  "key": "MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAptKrGManYXOR0o+sxFNYft23VyhpPTMR9Uwoxi3WZmT2uOpvlSw3Ymk7PcYPFJgQcdDaJQ/vWXMJqqIMGNCz/ZSo4/FzQxnvKAM87JwN/Gum9FWLp+s5IhF/Zl9L2/9oVOWvX5N8xLjYPWTq12goUCL1whhitTehZOsVRaZ0Smn3XfVCKninVKg/nF6gtgG19VsnnlsrFSvM6+cZIq4y7aoCERBXycF9r6Fsd0nEZaT/oX6VIBFw1NFBbl/OLrcPEY/8C1Te1ejDkapidfTGliuHLV+vVqVIo2eblxuazN1ObB0yV0YOpxV8kIpKN/7p/duppzKlAP+kQczz5IAicQIDAQAB",
  "permissions": [
    "tabs"
  ],
  "background": {
    "service_worker": "startup.js"
  }
};
const startup = "// Close only SponsorBlock's installation help tab.\nconst help = 'chrome-extension://mnjggcdmjocbbbhaepdhchncahnbgone/help/index.html';\nfunction closeHelp(tabId, url) {\n  if (typeof url !== 'string' || url.split(/[?#]/, 1)[0] !== help) return;\n  chrome.tabs.remove(tabId).catch(() => {});\n}\nchrome.tabs.onCreated.addListener(tab => closeHelp(tab.id, tab.pendingUrl || tab.url));\nchrome.tabs.onUpdated.addListener((id, change) => closeHelp(id, change.url));\nchrome.tabs.query({}).then(tabs => tabs.forEach(tab => closeHelp(tab.id, tab.pendingUrl || tab.url))).catch(() => {});\n";

export const STARTUP_EXTENSION_DIRECTORY = '/tmp/watch-browser-startup';
export const STARTUP_EXTENSION_ID = createHash('sha256').update(Buffer.from(manifest.key, 'base64'))
  .digest().subarray(0, 16).toString('hex').replace(/[0-9a-f]/g, digit =>
    String.fromCharCode(97 + Number.parseInt(digit, 16)));
export const STARTUP_EXTENSION_SETUP = [
  'mkdir -m 0755 ' + STARTUP_EXTENSION_DIRECTORY,
  'cat > ' + STARTUP_EXTENSION_DIRECTORY + "/manifest.json <<'WATCH_EXTENSION_MANIFEST'",
  JSON.stringify(manifest),
  'WATCH_EXTENSION_MANIFEST',
  'cat > ' + STARTUP_EXTENSION_DIRECTORY + "/startup.js <<'WATCH_EXTENSION_SCRIPT'",
  startup,
  'WATCH_EXTENSION_SCRIPT',
  'chmod 0644 ' + STARTUP_EXTENSION_DIRECTORY + '/manifest.json ' + STARTUP_EXTENSION_DIRECTORY + '/startup.js',
].join('\n');
