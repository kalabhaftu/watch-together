import type { Metadata, Viewport } from 'next';
import { ToastProvider } from './ui/toast-provider';
import './globals.css';

export const metadata: Metadata = {
  title: 'Watch — Watch together',
  description: 'A private watch party experience is taking shape.',
  applicationName: 'Watch',
};

export const viewport: Viewport = {
  themeColor: '#000000',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body><ToastProvider>{children}</ToastProvider></body>
    </html>
  );
}
