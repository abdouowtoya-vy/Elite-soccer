<?php
/**
 * Crée un compte administrateur ou change son mot de passe.
 * Usage (en ligne de commande uniquement) :
 *     php bin/create_admin.php <identifiant>
 * Le mot de passe est demandé de façon masquée.
 */

declare(strict_types=1);

if (PHP_SAPI !== 'cli') {
    exit("Ce script s'exécute uniquement en ligne de commande.\n");
}

require dirname(__DIR__) . '/src/bootstrap.php';

$username = $argv[1] ?? '';
if (!preg_match('/^[A-Za-z0-9_.-]{3,50}$/', $username)) {
    fwrite(STDERR, "Usage : php bin/create_admin.php <identifiant>\n(3 à 50 caractères : lettres, chiffres, _ . -)\n");
    exit(1);
}

/** Lecture masquée du mot de passe (sous Linux/macOS). */
function prompt_hidden(string $label): string
{
    echo $label;
    $tty = stripos(PHP_OS, 'WIN') !== 0 && posix_isatty_safe();
    if ($tty) {
        shell_exec('stty -echo');
    }
    $value = rtrim((string) fgets(STDIN), "\r\n");
    if ($tty) {
        shell_exec('stty echo');
        echo "\n";
    }
    return $value;
}

function posix_isatty_safe(): bool
{
    return function_exists('posix_isatty') ? posix_isatty(STDIN) : true;
}

$password = prompt_hidden('Mot de passe (12 caractères minimum) : ');
if (mb_strlen($password) < 12) {
    fwrite(STDERR, "Mot de passe trop court.\n");
    exit(1);
}
if (prompt_hidden('Confirmez le mot de passe : ') !== $password) {
    fwrite(STDERR, "Les mots de passe ne correspondent pas.\n");
    exit(1);
}

$stmt = db()->prepare(
    'INSERT INTO admins (username, password_hash) VALUES (?, ?)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash)'
);
$stmt->execute([$username, password_hash($password, PASSWORD_DEFAULT)]);

echo "Compte administrateur « {$username} » enregistré.\n";
