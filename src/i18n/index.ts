/**
 * Traduction du site public : français (par défaut) et arabe.
 * Textes repris tels quels de legacy-php/src/lang/*.php.
 * L'espace admin reste toujours en français.
 */
import fr from './fr.json';
import ar from './ar.json';

export type Lang = 'fr' | 'ar';
export const SUPPORTED_LANGS: readonly Lang[] = ['fr', 'ar'];

const dictionaries: Record<Lang, Record<string, string>> = { fr, ar };

export function isLang(v: unknown): v is Lang {
  return v === 'fr' || v === 'ar';
}

/**
 * Langue de la requête : ?lang=, puis cookie « lang », puis navigateur
 * (arabe → ar), sinon français.
 */
export function resolveLang(query: string | null | undefined, cookie: string | null | undefined, acceptLanguage: string | null | undefined): Lang {
  if (isLang(query)) return query;
  if (isLang(cookie)) return cookie;
  if ((acceptLanguage ?? '').toLowerCase().startsWith('ar')) return 'ar';
  return 'fr';
}

/** Traduit une clé ; {nom} est remplacé. Repli sur le français. */
export function t(lang: Lang, key: string, vars: Record<string, string | number> = {}): string {
  let text = dictionaries[lang][key] ?? dictionaries.fr[key] ?? key;
  for (const [name, value] of Object.entries(vars)) text = text.split(`{${name}}`).join(String(value));
  return text;
}

/** Textes utilisés par main.js (clés « js.* »), sans le préfixe. */
export function jsTranslations(lang: Lang): Record<string, string> {
  const out: Record<string, string> = {};
  for (const key of new Set([...Object.keys(dictionaries.fr), ...Object.keys(dictionaries[lang])])) {
    if (key.startsWith('js.')) out[key.slice(3)] = t(lang, key);
  }
  return out;
}

export function isRtl(lang: Lang): boolean {
  return lang === 'ar';
}
