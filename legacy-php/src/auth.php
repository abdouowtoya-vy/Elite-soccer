<?php
/**
 * Authentification de l'espace administrateur.
 */

declare(strict_types=1);

const LOGIN_MAX_ATTEMPTS = 5;      // tentatives échouées autorisées…
const LOGIN_WINDOW_MINUTES = 15;   // …sur cette période, par adresse IP
const SESSION_IDLE_SECONDS = 7200; // déconnexion après 2 h d'inactivité

function is_admin(): bool
{
    if (empty($_SESSION['admin_id'])) {
        return false;
    }
    if (time() - ($_SESSION['admin_seen'] ?? 0) > SESSION_IDLE_SECONDS) {
        admin_logout();
        return false;
    }
    $_SESSION['admin_seen'] = time();
    return true;
}

/** À appeler en tête de chaque page admin. */
function require_admin(): void
{
    set_lang('fr'); // l'espace admin est toujours en français
    if (!is_admin()) {
        redirect('login.php');
    }
}

/**
 * Limitation des essais : vrai si l'IP a atteint $max échecs de type $kind
 * (login | cancel) sur les $windowMinutes dernières minutes.
 */
function too_many_attempts(string $kind, int $max, int $windowMinutes): bool
{
    // Nettoyage des anciennes tentatives.
    db()->exec('DELETE FROM login_attempts WHERE attempted_at < (NOW() - INTERVAL 1 DAY)');

    $stmt = db()->prepare(
        'SELECT COUNT(*) FROM login_attempts
          WHERE kind = ? AND ip = ? AND attempted_at > (NOW() - INTERVAL ' . $windowMinutes . ' MINUTE)'
    );
    $stmt->execute([$kind, client_ip()]);
    return (int) $stmt->fetchColumn() >= $max;
}

function record_failed_attempt(string $kind): void
{
    db()->prepare('INSERT INTO login_attempts (kind, ip) VALUES (?, ?)')->execute([$kind, client_ip()]);
}

function clear_attempts(string $kind): void
{
    db()->prepare('DELETE FROM login_attempts WHERE kind = ? AND ip = ?')->execute([$kind, client_ip()]);
}

function login_is_locked(): bool
{
    return too_many_attempts('login', LOGIN_MAX_ATTEMPTS, LOGIN_WINDOW_MINUTES);
}

/** Tente une connexion ; retourne true en cas de succès. */
function admin_login(string $username, string $password): bool
{
    $stmt = db()->prepare('SELECT id, password_hash FROM admins WHERE username = ?');
    $stmt->execute([$username]);
    $admin = $stmt->fetch();

    // password_verify est appelé même si l'utilisateur n'existe pas,
    // pour ne pas révéler son existence par le temps de réponse.
    $hash = $admin['password_hash'] ?? '$2y$10$usesomesillystringfore7hnbRJHxXVLeakoG8K30oukPsA.ztMG';
    if (!password_verify($password, $hash) || !$admin) {
        record_failed_attempt('login');
        return false;
    }

    if (password_needs_rehash($admin['password_hash'], PASSWORD_DEFAULT)) {
        db()->prepare('UPDATE admins SET password_hash = ? WHERE id = ?')
            ->execute([password_hash($password, PASSWORD_DEFAULT), $admin['id']]);
    }

    clear_attempts('login');
    db()->prepare('UPDATE admins SET last_login_at = NOW() WHERE id = ?')->execute([$admin['id']]);

    session_regenerate_id(true); // empêche la fixation de session
    $_SESSION['admin_id'] = (int) $admin['id'];
    $_SESSION['admin_user'] = $username;
    $_SESSION['admin_seen'] = time();
    return true;
}

function admin_logout(): void
{
    $_SESSION = [];
    if (ini_get('session.use_cookies')) {
        $p = session_get_cookie_params();
        setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'], $p['secure'], $p['httponly']);
    }
    session_destroy();
}
