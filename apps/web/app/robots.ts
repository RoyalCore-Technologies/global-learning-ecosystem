import type { MetadataRoute } from 'next';

function resolveBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  return 'https://learnova.edu';
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolveBaseUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/explore', '/courses', '/communities', '/certificates/verify', '/pricing', '/about', '/support', '/contact', '/privacy', '/terms', '/cookies'],
        disallow: [
          '/api/',
          '/admin',
          '/founder',
          '/settings',
          '/profile/safety',
          '/messages',
          '/notifications',
          '/creator',
          '/auth/',
          '/demo',
          '/checkout',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
