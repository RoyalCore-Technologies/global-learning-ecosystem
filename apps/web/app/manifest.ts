import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Learnova Global Learning Ecosystem',
    short_name: 'Learnova',
    description: 'A knowledge-first academic, social, and creator learning ecosystem.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#080c14',
    theme_color: '#080c14',
    icons: [
      {
        src: '/icon-192.svg',
        sizes: '192x192',
        type: 'image/svg+xml',
      },
      {
        src: '/icon-512.svg',
        sizes: '512x512',
        type: 'image/svg+xml',
      },
    ],
  };
}
