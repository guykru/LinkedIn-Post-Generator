import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'LinkedIn Post Generator',
    short_name: 'Post Generator',
    description: 'Aus Stichworten werden LinkedIn-Posts, die nach dir klingen.',
    lang: 'de-CH',
    start_url: '/',
    display: 'standalone',
    background_color: '#050705',
    theme_color: '#050705',
    icons: [
      { src: '/icons/logo-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/logo-512.png', sizes: '512x512', type: 'image/png' },
    ],
  };
}
