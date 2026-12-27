/**
 * Mise en page du site public (français / arabe, RTL).
 * Le script public/assets/js/main.js est chargé APRÈS l'hydratation de
 * React : il peut alors modifier la page sans conflit.
 */
import Script from 'next/script';
import type { ReactNode } from 'react';
import { isRtl, jsTranslations, t } from '@/i18n';
import { pageContext } from '@/lib/request';

/** JSON sûr dans une balise <script type="application/json"> (comme JSON_HEX_TAG | JSON_HEX_AMP). */
function safeJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003C').replace(/>/g, '\\u003E').replace(/&/g, '\\u0026');
}

/**
 * Exécuté avant l'affichage : active les animations « reveal » (classe js)
 * et garde l'évènement d'installation Android s'il arrive avant main.js.
 */
const EARLY_SCRIPT = "document.documentElement.classList.add('js');"
  + "window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__esInstallPrompt=e;});";

export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { lang, nonce, csrf } = await pageContext();
  const rtl = isRtl(lang);
  const fonts = `https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700${rtl ? '&family=Cairo:wght@400;600;700;800' : ''}&display=swap`;

  return (
    <html lang={lang} dir={rtl ? 'rtl' : 'ltr'} suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>{t(lang, 'meta.title')}</title>
        <meta name="description" content={t(lang, 'meta.description')} />
        <meta name="theme-color" content="#062a1f" />
        {/* Application installable (PWA) */}
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/assets/img/app/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="Elite Soccer" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="csrf-token" content={csrf} />
        <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href={fonts} rel="stylesheet" precedence="default" />
        <link rel="stylesheet" href={`/assets/css/style.css?v=${process.env.ASSET_VERSION}`} precedence="default" />
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: EARLY_SCRIPT }} />
      </head>
      <body>
        {children}
        {/* Textes de l'interface pour main.js (données, non exécutées) */}
        <script type="application/json" id="i18n" dangerouslySetInnerHTML={{ __html: safeJson(jsTranslations(lang)) }} />
        <Script src={`/assets/js/main.js?v=${process.env.ASSET_VERSION}`} strategy="afterInteractive" nonce={nonce} />
      </body>
    </html>
  );
}
