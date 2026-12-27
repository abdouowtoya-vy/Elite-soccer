<?php
/**
 * Traduction du site public : français (par défaut) et arabe.
 *
 * Choix de la langue, dans l'ordre :
 *   1. paramètre ?lang=fr|ar (bouton du menu), mémorisé dans un cookie ;
 *   2. cookie « lang » d'une visite précédente ;
 *   3. langue du navigateur (arabe → ar) ;
 *   4. français.
 * L'espace admin reste toujours en français (voir require_admin()).
 * Les textes sont dans src/lang/fr.php et src/lang/ar.php.
 */

declare(strict_types=1);

const SUPPORTED_LANGS = ['fr', 'ar'];

/** Détermine la langue de la requête (appelé par bootstrap.php). */
function init_lang(): void
{
    $lang = null;

    $requested = $_GET['lang'] ?? null;
    if (is_string($requested) && in_array($requested, SUPPORTED_LANGS, true)) {
        $lang = $requested;
        if (PHP_SAPI !== 'cli' && !headers_sent()) {
            setcookie('lang', $lang, [
                'expires'  => time() + 365 * 86400,
                'path'     => '/',
                'secure'   => is_https(),
                'httponly' => true,
                'samesite' => 'Lax',
            ]);
        }
    } elseif (in_array($_COOKIE['lang'] ?? null, SUPPORTED_LANGS, true)) {
        $lang = $_COOKIE['lang'];
    } elseif (str_starts_with(strtolower((string) ($_SERVER['HTTP_ACCEPT_LANGUAGE'] ?? '')), 'ar')) {
        $lang = 'ar';
    }

    set_lang($lang ?? 'fr');
}

function set_lang(string $lang): void
{
    $GLOBALS['LANG'] = in_array($lang, SUPPORTED_LANGS, true) ? $lang : 'fr';
}

function lang(): string
{
    return $GLOBALS['LANG'] ?? 'fr';
}

function is_rtl(): bool
{
    return lang() === 'ar';
}

/** Dictionnaire de la langue courante (chargé une fois par langue). */
function translations(?string $lang = null): array
{
    static $cache = [];
    $lang ??= lang();
    return $cache[$lang] ??= require __DIR__ . "/lang/{$lang}.php";
}

/**
 * Traduit une clé ; {nom} est remplacé par $vars['nom'].
 * Si la clé manque en arabe, le texte français est utilisé.
 */
function t(string $key, array $vars = []): string
{
    $text = translations()[$key] ?? translations('fr')[$key] ?? $key;
    foreach ($vars as $name => $value) {
        $text = str_replace('{' . $name . '}', (string) $value, $text);
    }
    return $text;
}

/** Textes utilisés par main.js (clés « js.* »), sans le préfixe. */
function js_translations(): array
{
    $out = [];
    foreach (translations('fr') + translations() as $key => $_) {
        if (str_starts_with($key, 'js.')) {
            $out[substr($key, 3)] = t($key);
        }
    }
    return $out;
}

/** Date lisible dans la langue courante : « jeudi 24 décembre 2026 » / « الخميس 24 ديسمبر 2026 ». */
function format_date_local(string $ymd): string
{
    if (lang() === 'fr') {
        return format_date_fr($ymd);
    }
    static $days = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    static $months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو',
        'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

    $d = new DateTimeImmutable($ymd);
    return sprintf(
        '%s %d %s %d',
        $days[(int) $d->format('w')],
        (int) $d->format('j'),
        $months[(int) $d->format('n') - 1],
        (int) $d->format('Y')
    );
}
