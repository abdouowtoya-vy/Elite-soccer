import { describe, expect, it } from 'vitest';
import fr from '@/i18n/fr.json';
import ar from '@/i18n/ar.json';
import { jsTranslations, resolveLang, t } from '@/i18n';

describe('traductions', () => {
  it('toutes les clés françaises existent en arabe', () => {
    expect(Object.keys(fr).filter((k) => !(k in ar))).toEqual([]);
  });
  it('variables et repli', () => {
    expect(t('fr', 'err.cancel_late', { hours: 2 })).toContain('2 h');
    expect(t('ar', 'clé.inconnue')).toBe('clé.inconnue');
    expect(Object.keys(jsTranslations('ar')).length).toBeGreaterThan(10);
  });
  it('choix de la langue : ?lang, cookie, navigateur', () => {
    expect(resolveLang('ar', 'fr', 'fr')).toBe('ar');
    expect(resolveLang(null, 'ar', 'fr')).toBe('ar');
    expect(resolveLang(null, null, 'ar-MR,ar;q=0.9')).toBe('ar');
    expect(resolveLang('xx', 'yy', 'en')).toBe('fr');
  });
});
