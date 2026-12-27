/** Structure HTML commune des pages admin (toujours en français). */
import Script from 'next/script';
import type { ReactNode } from 'react';

const FONTS = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700;800&display=swap';

export function AdminHtml({ nonce, bodyClass, children }: { nonce: string; bodyClass?: string; children: ReactNode }) {
  return (
    <html lang="fr">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        <link rel="icon" href="/assets/img/favicon.svg" type="image/svg+xml" />
        <link rel="manifest" href="/admin-manifest.webmanifest" />
        <meta name="theme-color" content="#062a1f" />
        <link rel="apple-touch-icon" href="/assets/img/app/apple-touch-icon.png" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href={FONTS} rel="stylesheet" precedence="default" />
        <link rel="stylesheet" href={`/assets/css/admin.css?v=${process.env.ASSET_VERSION}`} precedence="default" />
      </head>
      <body className={bodyClass}>
        {children}
        <Script src={`/assets/js/admin.js?v=${process.env.ASSET_VERSION}`} strategy="afterInteractive" nonce={nonce} />
      </body>
    </html>
  );
}

export function CsrfField({ token }: { token: string }) {
  return <input type="hidden" name="csrf" value={token} />;
}

/** Titre de l'onglet (React le place dans <head>). */
export function AdminTitle({ children }: { children: string }) {
  return <title>{`${children} · Admin ELITE SOCCER`}</title>;
}
