import type { Metadata } from 'next';
import './globals.css';
import { I18nProvider } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/theme';
import { AuthProvider } from '@/lib/auth/auth-context';
import { DemoProvider } from '@/lib/demo/demo-context';
import { DemoBanner } from '@/components/demo/demo-banner';
import { SkipToContentLink } from '@/components/layout/skip-link';
import { ToastProvider } from '@/components/ui/toast';
import { NetworkStatus } from '@/components/ui/network-status';
import { KeyboardShortcutsProvider } from '@/components/ui/keyboard-shortcuts';

const appUrl =
  process.env.NEXT_PUBLIC_APP_URL && /^https?:\/\//i.test(process.env.NEXT_PUBLIC_APP_URL)
    ? process.env.NEXT_PUBLIC_APP_URL
    : 'https://learnova.edu';

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: 'Learnova — Global Learning & Social Ecosystem',
    template: '%s | Learnova',
  },
  description:
    'A knowledge-first social and learning ecosystem for students, educators, and creators.',
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.svg', type: 'image/svg+xml', sizes: '192x192' },
    ],
    apple: [{ url: '/icon-192.svg', type: 'image/svg+xml' }],
  },
  openGraph: {
    type: 'website',
    siteName: 'Learnova',
    title: 'Learnova — Global Learning & Social Ecosystem',
    description:
      'A knowledge-first social and learning ecosystem for students, educators, and creators.',
  },
  twitter: {
    card: 'summary',
    title: 'Learnova — Global Learning & Social Ecosystem',
    description:
      'A knowledge-first social and learning ecosystem for students, educators, and creators.',
  },
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('learnova_theme');
    var theme = (stored === 'light' || stored === 'dark' || stored === 'system') ? stored : 'light';
    var resolved = theme === 'system'
      ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
      : theme;
    var root = document.documentElement;
    if (resolved === 'dark') {
      root.classList.add('dark');
      root.classList.remove('light');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.add('light');
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
  } catch (e) {}
})();
`;

const localeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('learnova_preferred_language');
    var supported = ['en','es','fr','de','hi','te','zh','ar','ja','pt'];
    var norm = (typeof stored === 'string' ? stored.trim().toLowerCase().split(/[-_]/)[0] : 'en');
    var lang = supported.indexOf(norm) !== -1 ? norm : 'en';
    var root = document.documentElement;
    root.lang = lang;
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr" className="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript + localeInitScript }} />
      </head>
      <body className="antialiased bg-surface-secondary text-foreground selection:bg-brand-600 selection:text-white">
        <ThemeProvider defaultTheme="light">
          <I18nProvider>
            <SkipToContentLink />
            <DemoProvider>
              <AuthProvider>
                <ToastProvider>
                  <KeyboardShortcutsProvider>
                    <DemoBanner />
                    <NetworkStatus />
                    {children}
                  </KeyboardShortcutsProvider>
                </ToastProvider>
              </AuthProvider>
            </DemoProvider>
          </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
