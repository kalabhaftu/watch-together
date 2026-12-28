import { readSharedBrowserJoinResponse } from '../../../../../../packages/contracts/shared-browser';
import { createNekoViewerClient } from '../../../../../../packages/shared-browser/neko-client-port';
import {
  mountNekoViewer, type SharedBrowserNekoHandle,
} from '../../../../../../packages/shared-browser/neko-adapter';

export type {
  SharedBrowserNekoHandle, SharedBrowserNekoInput, SharedBrowserNekoStatus, SharedBrowserMediaStatus,
} from '../../../../../../packages/shared-browser/neko-adapter';

export type MountSharedBrowserNekoOptions = {
  container: HTMLElement;
  join: unknown;
  isAuthorizedController?: () => boolean;
  signal?: AbortSignal;
};

export async function mountSharedBrowserNeko(options: MountSharedBrowserNekoOptions): Promise<SharedBrowserNekoHandle> {
  const join = readSharedBrowserJoinResponse(options.join);
  if (!join) throw new Error('The shared browser connection is invalid.');
  const gatewayUrl = new URL(join.gatewayPath, window.location.origin);
  return mountNekoViewer({
    container: options.container, gatewayUrl: gatewayUrl.href, expiresAt: join.expiresAt,
    signal: options.signal, isAuthorizedController: options.isAuthorizedController,
    validateGatewayUrl: (url) => url.origin === window.location.origin && !url.search && !url.hash && !url.username && !url.password,
    loadClient: async () => {
      const { NekoClient, WebRTCTransport } = await import('@m1k1o/neko');
      return createNekoViewerClient(WebRTCTransport.supported(),
        () => new WebRTCTransport({ iceTransportPolicy: 'relay' }),
        (transport) => new NekoClient({ autologin: false, autoconnect: false, autoplay: true, clipboard: false, transport }));
    },
  });
}
