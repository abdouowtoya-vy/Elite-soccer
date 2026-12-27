<?php
/**
 * Fonctions utilitaires : configuration, échappement, CSRF, JSON,
 * validation des numéros de téléphone et formatage des dates.
 */

declare(strict_types=1);

/* Solutions de repli si l'extension mbstring est absente de l'hébergement. */
if (!function_exists('mb_strlen')) {
    function mb_strlen(string $s): int
    {
        return (int) preg_match_all('/./us', $s);
    }
}
if (!function_exists('mb_substr')) {
    function mb_substr(string $s, int $start, ?int $length = null): string
    {
        preg_match_all('/./us', $s, $m);
        return implode('', array_slice($m[0], $start, $length));
    }
}

/**
 * Lit une valeur de configuration en notation pointée : config('db.host').
 */
function config(string $key, mixed $default = null): mixed
{
    $value = $GLOBALS['CONFIG'] ?? [];
    foreach (explode('.', $key) as $part) {
        if (!is_array($value) || !array_key_exists($part, $value)) {
            return $default;
        }
        $value = $value[$part];
    }
    return $value;
}

/** Échappe une valeur pour un affichage HTML sûr. */
function e(mixed $value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function is_https(): bool
{
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}

/* ------------------------------------------------------------------ */
/* CSRF                                                                */
/* ------------------------------------------------------------------ */

function csrf_token(): string
{
    if (empty($_SESSION['csrf'])) {
        $_SESSION['csrf'] = bin2hex(random_bytes(32));
    }
    return $_SESSION['csrf'];
}

function csrf_field(): string
{
    return '<input type="hidden" name="csrf" value="' . e(csrf_token()) . '">';
}

function csrf_valid(?string $token): bool
{
    return is_string($token) && !empty($_SESSION['csrf']) && hash_equals($_SESSION['csrf'], $token);
}

/** Interrompt la requête si le jeton CSRF d'un formulaire POST est invalide. */
function require_csrf(): void
{
    if (!csrf_valid($_POST['csrf'] ?? null)) {
        http_response_code(419);
        exit('Session expirée. Veuillez recharger la page.');
    }
}

/* ------------------------------------------------------------------ */
/* Réponses                                                            */
/* ------------------------------------------------------------------ */

/** Envoie une réponse JSON. N'arrête pas le script (voir book.php). */
function json_response(array $data, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
}

function redirect(string $url): never
{
    header('Location: ' . $url);
    exit;
}

/** Message flash affiché une seule fois (admin). */
function flash(string $type, string $message): void
{
    $_SESSION['flash'][] = ['type' => $type, 'message' => $message];
}

function take_flashes(): array
{
    $messages = $_SESSION['flash'] ?? [];
    unset($_SESSION['flash']);
    return $messages;
}

/* ------------------------------------------------------------------ */
/* Téléphone                                                           */
/* ------------------------------------------------------------------ */

/**
 * Valide et normalise un numéro MAURITANIEN (seuls acceptés) au format
 * international sans « + » : 222XXXXXXXX.
 *
 * Formats acceptés : 22334455 · 22 33 44 55 · +222 22 33 44 55 ·
 * 00222 22334455 · 222 22334455. Le numéro (8 chiffres) doit commencer
 * par 2, 3 ou 4 (Chinguitel, Mattel, Mauritel).
 * Retourne null pour tout autre numéro, y compris étranger.
 */
function normalize_phone(string $raw): ?string
{
    $digits = preg_replace('/\D+/', '', $raw) ?? '';

    // Retire l'indicatif éventuel : 00222… ou 222… (+ déjà retiré avec les non-chiffres).
    if (strlen($digits) === 13 && str_starts_with($digits, '00222')) {
        $digits = substr($digits, 5);
    } elseif (strlen($digits) === 11 && str_starts_with($digits, '222')) {
        $digits = substr($digits, 3);
    }

    return preg_match('/^[234]\d{7}$/', $digits) ? '222' . $digits : null;
}

/** Affichage lisible : 22222334455 → +222 22 33 44 55 */
function format_phone(string $phone): string
{
    if (preg_match('/^222(\d{2})(\d{2})(\d{2})(\d{2})$/', $phone, $m)) {
        return "+222 {$m[1]} {$m[2]} {$m[3]} {$m[4]}";
    }
    return '+' . $phone;
}

/* ------------------------------------------------------------------ */
/* Dates                                                               */
/* ------------------------------------------------------------------ */

/** Valide une date AAAA-MM-JJ et retourne l'objet, sinon null. */
function parse_date(?string $value): ?DateTimeImmutable
{
    if (!is_string($value)) {
        return null;
    }
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    return ($date && $date->format('Y-m-d') === $value) ? $date : null;
}

/** « samedi 26 décembre 2026 » sans dépendre de l'extension intl. */
function format_date_fr(string $ymd): string
{
    static $days = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
    static $months = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet',
        'août', 'septembre', 'octobre', 'novembre', 'décembre'];

    $d = new DateTimeImmutable($ymd);
    return sprintf(
        '%s %d %s %d',
        $days[(int) $d->format('w')],
        (int) $d->format('j'),
        $months[(int) $d->format('n') - 1],
        (int) $d->format('Y')
    );
}

/** « 18:00 » à partir de « 18:00:00 ». */
function hm(string $time): string
{
    return substr($time, 0, 5);
}

function weekday_name(int $weekday): string
{
    return ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'][$weekday];
}

/** Adresse IP du client (utilisée pour limiter les tentatives). */
function client_ip(): string
{
    return substr($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0', 0, 45);
}
