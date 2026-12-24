<?php
/**
 * Déconnexion (POST uniquement, protégée par CSRF).
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] === 'POST' && csrf_valid($_POST['csrf'] ?? null)) {
    admin_logout();
}
redirect('login.php');
