import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { NextConfig } from 'next';

// Empreinte des CSS/JS du site, ajoutée à leur adresse (?v=…) : quand un fichier
// change, l'adresse change et les téléphones téléchargent la nouvelle version
// au lieu de garder l'ancienne en cache (7 jours).
const assetVersion = createHash('sha256')
  .update(['css/style.css', 'css/admin.css', 'js/main.js', 'js/admin.js'].map((f) => readFileSync(`public/assets/${f}`)).join('\n'))
  .digest('hex')
  .slice(0, 10);

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=31536000' },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  env: { ASSET_VERSION: assetVersion },
  // Images déjà optimisées : pas de service d'optimisation (évite tout coût).
  images: { unoptimized: true },
  async headers() {
    return [
      { source: '/:path*', headers: securityHeaders },
      { source: '/sw.js', headers: [{ key: 'Cache-Control', value: 'no-cache' }, { key: 'Service-Worker-Allowed', value: '/' }] },
      { source: '/manifest.webmanifest', headers: [{ key: 'Content-Type', value: 'application/manifest+json' }] },
      { source: '/assets/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=604800' }] },
      { source: '/admin/:path*', headers: [{ key: 'X-Robots-Tag', value: 'noindex, nofollow' }, { key: 'Cache-Control', value: 'no-store' }] },
    ];
  },
  // Anciennes adresses PHP → nouvelles routes (liens et favoris existants).
  async redirects() {
    return [
      { source: '/index.php', destination: '/', permanent: true },
      { source: '/admin/index.php', destination: '/admin', permanent: true },
      { source: '/admin/login.php', destination: '/admin/login', permanent: true },
      { source: '/admin/reservations.php', destination: '/admin/reservations', permanent: true },
      { source: '/admin/subscriptions.php', destination: '/admin/subscriptions', permanent: true },
      { source: '/admin/clients.php', destination: '/admin/clients', permanent: true },
      { source: '/admin/hours.php', destination: '/admin/hours', permanent: true },
      { source: '/admin/reservation_form.php', destination: '/admin/reservations/edit', permanent: true },
    ];
  },
};

export default nextConfig;

// Développement local avec les liaisons Cloudflare (sans effet en production).
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';
initOpenNextCloudflareForDev();
