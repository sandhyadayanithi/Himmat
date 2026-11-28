import type { Metadata, Viewport } from 'next';
import { PwaRegister } from '@/components/pwa/PwaRegister';
import './globals.css';

export const metadata: Metadata = {
  title: 'HERShield — Your safety. Your voice. Your shield.',
  description:
    'AI-powered women’s safety Progressive Web Application with calm, reliable Safety Mode protection.',
  manifest: '/manifest.json',
  applicationName: 'HERShield',
  icons: {
    icon: '/icons/icon.svg',
    apple: '/icons/icon.svg',
  },
};

export const viewport: Viewport = {
  themeColor: '#F4C542',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="bg-light-surface text-light-on-surface font-body antialiased">
        <PwaRegister />
        {children}
      </body>
    </html>
  );
}
