import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Wedding Week Invites',
    short_name: 'Invites',
    description: 'Guest lists, WhatsApp invites and RSVPs for the wedding week.',
    start_url: '/',
    display: 'standalone',
    background_color: '#2a1530',
    theme_color: '#2a1530',
    icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
  };
}
