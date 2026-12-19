/**
 * Learnova Capacitor Mobile Wrapper Configuration Template
 *
 * NOTE: Next.js (`apps/web/next.config.mjs`) runs in App Router SSR + Middleware mode
 * (not `output: 'export'` static HTML), so `.next` does not produce a standalone `out/` bundle.
 * Capacitor uses `server.url` pointing to the verified HTTPS Learnova web deployment,
 * with `@capacitor/core`, `@capacitor/android`, and `@capacitor/ios` to be installed by the
 * owner only when native mobile builds begin.
 */
const config = {
  appId: 'com.royalcore.learnova',
  appName: 'Learnova',
  webDir: '.next',
  server: {
    url: process.env.NEXT_PUBLIC_APP_URL || 'https://learnova.edu',
    androidScheme: 'https',
    iosScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      backgroundColor: '#080c14',
    },
  },
};

export default config;
