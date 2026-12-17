import type { Metadata, Viewport } from 'next';
import { CommandPalette } from './ui/command-palette/command-palette';
import { ServiceWorkerRegistration } from './service-worker-registration';
import { ToastProvider } from './ui/toast-provider';
import { SiteLegalFooter } from './site-legal-footer';
import './globals.css';

export const metadata: Metadata = {
  title: 'Watch — Watch together',
  description: 'A private watch party experience is taking shape.',
  applicationName: 'Watch',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/pwa-icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: '/icon-192.png',
  },
  appleWebApp: {
    capable: true,
    title: 'Watch',
    statusBarStyle: 'black-translucent',
  },
};

export const viewport: Viewport = {
  themeColor: '#000000',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <ToastProvider>{children}</ToastProvider>
        <SiteLegalFooter />
        <CommandPalette />
        <ServiceWorkerRegistration />
      </body>
    </html>
  );
}
