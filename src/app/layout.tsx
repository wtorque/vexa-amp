import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

// Self-hosted via next/font — no runtime request to fonts.googleapis.com.
const jakarta = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-sans' });
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  title: 'Vexa Amplifier — Premium Music Player',
  description: 'Stream, enhance, and master your music with Vexa Amplifier. Professional audio processing, 10-band EQ, bass enhancement, and more.',
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f1ec' },
    { media: '(prefers-color-scheme: dark)', color: '#16171a' },
  ],
};

// Applies a saved light/dark override before first paint so the page never
// flashes the wrong theme. Reads the zustand-persisted store directly.
const THEME_INIT = `try{var s=JSON.parse(localStorage.getItem('vexa-amplifier-state')||'null');var t=s&&s.state&&s.state.theme;if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${jakarta.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body>
        {children}
        <Script id="theme-init" strategy="beforeInteractive">{THEME_INIT}</Script>
      </body>
    </html>
  );
}
