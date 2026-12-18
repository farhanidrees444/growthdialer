import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'GrowthDialer',
    short_name: 'GrowthDialer',
    description: 'AI sales dialer — record, transcribe, and analyze every call.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#0A0A0C',
    theme_color: '#6A5AF0',
    orientation: 'portrait-primary',
    icons: [
      { src: '/brand/mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' },
      { src: '/brand/app-icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
      { src: '/brand/app-icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
