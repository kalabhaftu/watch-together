import type { Metadata, Viewport } from 'next';
import { ServiceWorkerRegistration } from './service-worker-registration';
import { PwaInstallProvider } from './pwa/install-provider';
import { ToastProvider } from './ui/toast-provider';
import { ConfirmationProvider } from './ui/confirmation-provider';
import { LocalFilePlaybackSessionProvider } from './rooms/local-file-playback-session';
import { ViewerProvider } from './viewer';
import { DirectCallsProvider } from '@/lib/direct-calls/direct-calls-provider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Watch — Watch together',
  description: 'Watch videos with friends in private rooms with synced playback and chat.',
  applicationName: 'Watch',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/apple-touch-icon.png',
  },
  appleWebApp: {
    capable: true,
    title: 'Watch',
    statusBarStyle: 'black-translucent',
  },
};

export const viewport: Viewport = {
  themeColor: '#000000',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <PwaInstallProvider><LocalFilePlaybackSessionProvider>
          <ViewerProvider><DirectCallsProvider>
            <ToastProvider><ConfirmationProvider>{children}</ConfirmationProvider></ToastProvider>
          </DirectCallsProvider></ViewerProvider>
        </LocalFilePlaybackSessionProvider></PwaInstallProvider>
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
