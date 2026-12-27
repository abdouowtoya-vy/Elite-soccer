import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const config = [
  ...nextVitals,
  ...nextTs,
  {
    ignores: ['node_modules/**', '.next/**', '.open-next/**', '.wrangler/**', 'legacy-php/**', 'next-env.d.ts', 'cloudflare-env.d.ts', 'test-results/**', 'playwright-report/**'],
  },
  {
    // Le site garde des balises <img> et <a> classiques (même rendu que la version PHP,
    // images déjà optimisées, navigation sans routeur client).
    // Les feuilles de style existantes (public/assets/css) sont reprises telles quelles.
    rules: {
      '@next/next/no-img-element': 'off',
      '@next/next/no-html-link-for-pages': 'off',
      '@next/next/no-css-tags': 'off',
      '@next/next/no-head-element': 'off',
    },
  },
];

export default config;
