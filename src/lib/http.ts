/**
 * Outils pour les routes API : réponses JSON, CSRF, adresse IP, langue.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { resolveLang, t, type Lang } from '@/i18n';
import { safeEqual } from '@/lib/crypto';
import { BookingValidationError } from '@/features/booking/rules';

export const CSRF_COOKIE = 'es_csrf';

export function json(data: unknown, status = 200): NextResponse {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
}

export function langOf(req: NextRequest): Lang {
  return resolveLang(null, req.cookies.get('lang')?.value, req.headers.get('accept-language'));
}

/** Adresse IP du client (Cloudflare : CF-Connecting-IP). */
export function clientIp(req: NextRequest): string {
  return (req.headers.get('cf-connecting-ip')
    ?? req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    ?? '0.0.0.0').slice(0, 45);
}

/** La requête vient-elle de notre propre site ? (Origin / Sec-Fetch-Site) */
export function sameOrigin(req: NextRequest): boolean {
  const site = req.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = req.headers.get('origin');
  if (origin) {
    const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host');
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return true;
}

/** CSRF « double soumission » : jeton du formulaire = jeton du cookie, même origine. */
export function csrfValid(req: NextRequest, token: unknown): boolean {
  const cookie = req.cookies.get(CSRF_COOKIE)?.value;
  return sameOrigin(req) && typeof token === 'string' && !!cookie && token.length === cookie.length && safeEqual(token, cookie);
}

/** Lit un corps JSON objet, sinon null. */
export async function readJson(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const data = await req.json();
    return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function validationMessage(lang: Lang, e: BookingValidationError): string {
  return e.raw ?? t(lang, e.key, e.vars);
}

export const str = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));

/**
 * Redirection 303 RELATIVE (« Location: /admin ») : le navigateur reste sur
 * le même domaine que la page, quel que soit le nom d'hôte vu par le serveur.
 */
export function seeOther(path: string): NextResponse {
  return new NextResponse(null, { status: 303, headers: { Location: path, 'Cache-Control': 'no-store' } });
}
