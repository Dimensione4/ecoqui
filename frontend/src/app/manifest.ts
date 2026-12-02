import type { MetadataRoute } from 'next';
import it from '../../messages/it.json';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'Ecoqui',
    short_name: 'Ecoqui',
    description: it.meta.description,
    lang: 'it',
    dir: 'ltr',
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f7f9ff',
    theme_color: '#137333',
    categories: ['utilities', 'lifestyle'],
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Segnala un rifiuto',
        short_name: 'Segnala',
        url: '/segnala',
        icons: [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
      },
    ],
  };
}
