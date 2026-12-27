/** Contexte de la requête pour les pages (langue, nonce CSP, jeton CSRF). */
import 'server-only';
import { cookies, headers } from 'next/headers';
import { resolveLang, type Lang } from '@/i18n';

export async function pageContext(): Promise<{ lang: Lang; nonce: string; csrf: string }> {
  const h = await headers();
  const c = await cookies();
  return {
    lang: resolveLang(h.get('x-lang'), c.get('lang')?.value, h.get('accept-language')),
    nonce: h.get('x-nonce') ?? '',
    csrf: h.get('x-csrf-token') ?? '',
  };
}
