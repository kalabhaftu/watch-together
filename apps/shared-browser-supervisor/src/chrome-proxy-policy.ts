const CHROME_WEB_STORE_UPDATE_URL = 'https://clients2.google.com/service/update2/crx';
// uBlock Origin Lite is the Manifest V3 build maintained by uBlock Origin;
// classic uBlock Origin is Manifest V2 and is no longer available on current Chromium.
const UBLOCK_ORIGIN_LITE_EXTENSION_ID = 'ddkjiahejlhfcafbddmgiahcphecmpfh';
const SPONSORBLOCK_EXTENSION_ID = 'mnjggcdmjocbbbhaepdhchncahnbgone';
const FORCE_INSTALLED_EXTENSION_IDS = [UBLOCK_ORIGIN_LITE_EXTENSION_ID, SPONSORBLOCK_EXTENSION_ID] as const;

const PINNED_Neko_Chromium_DEFAULT_POLICY = {
  AutofillAddressEnabled: false,
  AutofillCreditCardEnabled: false,
  BrowserSignin: 0,
  DefaultNotificationsSetting: 2,
  DeveloperToolsAvailability: 2,
  EditBookmarksEnabled: false,
  FullscreenAllowed: true,
  IncognitoModeAvailability: 1,
  SyncDisabled: true,
  AutoplayAllowed: true,
  BrowserAddPersonEnabled: false,
  BrowserGuestModeEnabled: false,
  DefaultPopupsSetting: 2,
  DownloadRestrictions: 3,
  AudioCaptureAllowed: false,
  VideoCaptureAllowed: false,
  AllowFileSelectionDialogs: false,
  PromptForDownloadLocation: false,
  BookmarkBarEnabled: false,
  PasswordManagerEnabled: false,
  BrowserLabsEnabled: false,
  CommandLineFlagSecurityWarningsEnabled: false,
  URLBlocklist: ['file://*', 'chrome://policy'],
  ExtensionInstallForcelist: FORCE_INSTALLED_EXTENSION_IDS.map(
    (extensionId) => `${extensionId};${CHROME_WEB_STORE_UPDATE_URL}`,
  ),
  ExtensionInstallAllowlist: [...FORCE_INSTALLED_EXTENSION_IDS],
  ExtensionInstallBlocklist: ['*'],
  '3rdparty': {
    extensions: {
      [UBLOCK_ORIGIN_LITE_EXTENSION_ID]: {
        defaultFiltering: 'optimal',
        disableFirstRunPage: true,
        disabledFeatures: ['dashboard', 'filteringMode', 'picker', 'zapper'],
      },
    },
  },
} as const;

function writeOctal(header: Buffer, start: number, length: number, value: number): void {
  const text = Math.floor(value).toString(8).padStart(length - 1, '0').slice(-(length - 1));
  header.write(text, start, length - 1, 'ascii');
  header[start + length - 1] = 0;
}

function tarEntry(name: string, contents: Buffer): Buffer {
  const header = Buffer.alloc(512, 0);
  header.write(name, 0, 100, 'utf8');
  writeOctal(header, 100, 8, 0o644);
  writeOctal(header, 108, 8, 0);
  writeOctal(header, 116, 8, 0);
  writeOctal(header, 124, 12, contents.byteLength);
  writeOctal(header, 136, 12, 0);
  header.fill(0x20, 148, 156);
  header[156] = '0'.charCodeAt(0);
  header.write('ustar\0', 257, 6, 'ascii');
  header.write('00', 263, 2, 'ascii');
  header.write('root', 265, 32, 'ascii');
  header.write('root', 297, 32, 'ascii');
  const checksum = header.reduce((sum, byte) => sum + byte, 0);
  const checksumText = checksum.toString(8).padStart(6, '0');
  header.write(checksumText, 148, 6, 'ascii');
  header[154] = 0;
  header[155] = 0x20;

  const paddedContentsLength = Math.ceil(contents.byteLength / 512) * 512;
  const paddedContents = Buffer.alloc(paddedContentsLength, 0);
  contents.copy(paddedContents);
  return Buffer.concat([header, paddedContents]);
}

function parseProxyUrl(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (
    url.protocol !== 'http:' ||
    url.hostname !== 'egress.shared-browser.internal' ||
    url.port !== '3128' ||
    url.username || url.password ||
    (url.pathname !== '/' && url.pathname !== '') ||
    url.search || url.hash
  ) return null;
  return `http://${url.hostname}:3128`;
}

/**
 * Builds the exact Neko v3.2.0 Chromium managed policy with a mandatory proxy.
 * Neko's pinned Chromium Dockerfile installs this file at
 * /etc/chromium/policies/managed/policies.json.
 */
export function buildChromeProxyPolicy(proxyUrl: string): Buffer {
  const validatedProxyUrl = parseProxyUrl(proxyUrl);
  if (!validatedProxyUrl) throw new Error('Shared browser egress proxy configuration is invalid.');
  const policy = {
    ...PINNED_Neko_Chromium_DEFAULT_POLICY,
    // Controllers can send arbitrary browser shortcuts. Restrict internal pages
    // while retaining the new-tab page used for ordinary navigation.
    URLBlocklist: ['file://*', 'chrome://*', 'chrome-extension://*'],
    URLAllowlist: ['chrome://newtab', 'chrome://new-tab-page'],
    // Chromium otherwise gathers WebRTC candidates on every interface, outside
    // the HTTP proxy. Neko's separate server process owns the display stream.
    WebRtcIPHandling: 'disable_non_proxied_udp',
    ProxySettings: {
      ProxyMode: 'fixed_servers',
      ProxyServer: validatedProxyUrl,
      ProxyBypassList: '<-loopback>',
    },
  };
  return Buffer.from(JSON.stringify(policy), 'utf8');
}

/** Creates a small ustar archive for Docker's container archive PUT endpoint. */
export function archiveChromeProxyPolicy(proxyUrl: string): Buffer {
  const policy = buildChromeProxyPolicy(proxyUrl);
  return Buffer.concat([tarEntry('policies.json', policy), Buffer.alloc(1024, 0)]);
}
