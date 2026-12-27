/**
 * Exécuté avant chaque page et chaque API :
 *  - Content-Security-Policy avec nonce (scripts inline de Next.js) ;
 *  - langue : ?lang=fr|ar mémorisé dans un cookie (1 an) ;
 *  - jeton CSRF (cookie « double soumission ») ;
 *  - message flash de l'admin (lu une seule fois) ;
 *  - admin : rafraîchit la session Supabase et déconnecte après 2 h
 *    d'inactivité.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const SESSION_IDLE_SECONDS = 7200;
const isProd = process.env.NODE_ENV === 'production';

function randomToken(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

function csp(nonce: string): string {
  return [
    "default-src 'self'",
    "img-src 'self' data:",
    "style-src 'self' https://fonts.googleapis.com",
    'font-src https://fonts.gstatic.com',
    'frame-src https://www.google.com https://maps.google.com',
    `script-src 'self' 'nonce-${nonce}'${isProd ? '' : " 'unsafe-eval'"}`,
    `connect-src 'self'${isProd ? '' : ' ws:'}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

const secureCookie = (req: NextRequest) => req.nextUrl.protocol === 'https:';

export async function proxy(req: NextRequest) {
  const { pathname, searchParams } = req.nextUrl;
  const nonce = btoa(randomToken(16));
  const headers = new Headers(req.headers);
  headers.set('x-nonce', nonce);
  headers.set('x-pathname', pathname);
  headers.set('content-security-policy', csp(nonce));

  const csrf = req.cookies.get('es_csrf')?.value ?? randomToken(32);
  headers.set('x-csrf-token', csrf);

  const lang = searchParams.get('lang');
  if (lang === 'fr' || lang === 'ar') headers.set('x-lang', lang);

  const flash = req.cookies.get('es_flash')?.value;
  if (flash) headers.set('x-flash', flash);

  // Requête transmise à la page / l'API, avec les cookies éventuellement mis à jour.
  let res = NextResponse.next({ request: { headers } });

  const isAdmin = pathname === '/admin' || pathname.startsWith('/admin/');
  const isAdminLogin = pathname === '/admin/login';
  if (isAdmin && !isAdminLogin && process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY) {
    const supabase = createServerClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) req.cookies.set(name, value);
          headers.set('cookie', req.cookies.toString());
          res = NextResponse.next({ request: { headers } });
          for (const { name, value, options } of list) res.cookies.set(name, value, options);
        },
      },
    });

    const seen = Number(req.cookies.get('es_seen')?.value ?? 0);
    const idle = !seen || Date.now() / 1000 - seen > SESSION_IDLE_SECONDS;
    const { data } = await supabase.auth.getUser();
    if (data.user && idle) {
      await supabase.auth.signOut({ scope: 'local' });
      const redirect = new NextResponse(null, { status: 307, headers: { Location: '/admin/login' } });
      for (const c of res.cookies.getAll()) redirect.cookies.set(c);
      redirect.cookies.delete('es_seen');
      return redirect;
    }
    if (data.user) {
      res.cookies.set('es_seen', String(Math.floor(Date.now() / 1000)), {
        httpOnly: true, sameSite: 'lax', secure: secureCookie(req), path: '/', maxAge: SESSION_IDLE_SECONDS,
      });
    }
  }

  res.headers.set('Content-Security-Policy', csp(nonce));
  if (!req.cookies.get('es_csrf')) {
    res.cookies.set('es_csrf', csrf, { httpOnly: true, sameSite: 'lax', secure: secureCookie(req), path: '/' });
  }
  if (lang === 'fr' || lang === 'ar') {
    res.cookies.set('lang', lang, { httpOnly: true, sameSite: 'lax', secure: secureCookie(req), path: '/', maxAge: 365 * 86400 });
  }
  if (flash) res.cookies.delete('es_flash');
  return res;
}

export const config = {
  matcher: [
    // Tout sauf les fichiers statiques.
    '/((?!_next/static|_next/image|assets/|favicon|manifest.webmanifest|sw.js|offline.html|robots.txt).*)',
  ],
};
