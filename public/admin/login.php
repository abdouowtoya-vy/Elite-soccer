<?php
/**
 * Connexion à l'espace administrateur.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';

if (is_admin()) {
    redirect('index.php');
}

$error = '';
$username = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $username = trim((string) ($_POST['username'] ?? ''));
    $password = (string) ($_POST['password'] ?? '');

    if (!csrf_valid($_POST['csrf'] ?? null)) {
        $error = 'Session expirée, veuillez réessayer.';
    } elseif (login_is_locked()) {
        $error = 'Trop de tentatives. Réessayez dans ' . LOGIN_WINDOW_MINUTES . ' minutes.';
    } elseif ($username === '' || $password === '' || !admin_login($username, $password)) {
        $error = 'Identifiant ou mot de passe incorrect.';
    } else {
        redirect('index.php');
    }
}
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>Connexion · Admin ELITE SOCCER</title>
    <link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="../assets/css/admin.css">
</head>
<body class="login-page">
<form method="post" class="login-card" autocomplete="on">
    <h1>ELITE <strong>SOCCER</strong></h1>
    <p class="muted">Espace administrateur</p>

    <?php if ($error): ?>
        <div class="flash flash-error" role="alert"><?= e($error) ?></div>
    <?php endif; ?>

    <?= csrf_field() ?>
    <label for="username">Identifiant</label>
    <input id="username" name="username" value="<?= e($username) ?>" autocomplete="username" required autofocus>

    <label for="password">Mot de passe</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required>

    <button type="submit" class="btn btn-primary btn-block">Se connecter</button>
    <a class="back" href="../">← Retour au site</a>
</form>
</body>
</html>
