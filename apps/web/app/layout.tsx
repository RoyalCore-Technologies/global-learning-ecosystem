import type { Metadata } from 'next';
import './globals.css';
import { I18nProvider } from '@/lib/i18n';
import { ThemeProvider } from '@/lib/theme';
import { DemoProvider } from '@/lib/demo/demo-context';
import { DemoBanner } from '@/components/demo/demo-banner';
import { ToastProvider } from '@/components/ui/toast';
import { NetworkStatus } from '@/components/ui/network-status';
import { KeyboardShortcutsProvider } from '@/components/ui/keyboard-shortcuts';

export const metadata: Metadata = {
  title: 'Learnova — Global Learning & Social Ecosystem',
  description: 'A knowledge-first social and learning ecosystem for students, educators, and creators.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" dir="ltr">
      <body className="antialiased selection:bg-brand-500 selection:text-white">
        <ThemeProvider defaultTheme="system">
        <I18nProvider>
          <DemoProvider>
            <ToastProvider>
              <KeyboardShortcutsProvider>
                <DemoBanner />
                <NetworkStatus />
                {children}
              </KeyboardShortcutsProvider>
            </ToastProvider>
          </DemoProvider>
        </I18nProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
