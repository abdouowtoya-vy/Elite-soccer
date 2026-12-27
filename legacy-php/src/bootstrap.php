<?php
/**
 * Point d'entrée commun à toutes les pages et API.
 * Charge la configuration, règle le fuseau horaire, la gestion d'erreurs,
 * les en-têtes de sécurité et la session.
 */

declare(strict_types=1);

define('ROOT_DIR', dirname(__DIR__));

$configFile = ROOT_DIR . '/config/config.php';
if (!is_file($configFile)) {
    http_response_code(500);
    exit('Configuration manquante : copiez config/config.example.php en config/config.php.');
}

/** @var array $CONFIG Configuration globale (lecture via config()). */
$GLOBALS['CONFIG'] = require $configFile;

require_once __DIR__ . '/helpers.php';
require_once __DIR__ . '/i18n.php';
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/Booking.php';
require_once __DIR__ . '/Subscription.php';
require_once __DIR__ . '/WhatsApp.php';
require_once __DIR__ . '/auth.php';

date_default_timezone_set(config('app.timezone', 'Africa/Nouakchott'));

// Erreurs : affichées en local, journalisées en production.
error_reporting(E_ALL);
ini_set('display_errors', config('app.debug') ? '1' : '0');
ini_set('log_errors', '1');

// Exécuté uniquement en contexte web (pas en ligne de commande).
if (PHP_SAPI !== 'cli') {
    // En-têtes de sécurité.
    header('X-Content-Type-Options: nosniff');
    header('X-Frame-Options: DENY');
    header('Referrer-Policy: strict-origin-when-cross-origin');
    header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
    header(
        "Content-Security-Policy: default-src 'self'; "
        . "img-src 'self' data:; "
        . "style-src 'self' https://fonts.googleapis.com; "
        . "font-src https://fonts.gstatic.com; "
        . "frame-src https://www.google.com https://maps.google.com; "
        . "script-src 'self'; connect-src 'self'; "
        . "base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
    );

    // Session sécurisée.
    session_name('ELITESESSID');
    session_set_cookie_params([
        'lifetime' => 0,
        'path'     => '/',
        'secure'   => is_https(),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
    ini_set('session.use_strict_mode', '1');
    session_start();

    // Langue du site public (français / arabe).
    init_lang();
} else {
    set_lang('fr');
}
