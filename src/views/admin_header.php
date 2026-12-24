<?php
/**
 * En-tête commun des pages admin.
 * Variables attendues : $pageTitle (string), $active (string : clé du menu).
 */
$menu = [
    'dashboard'    => ['index.php', 'Tableau de bord'],
    'reservations' => ['reservations.php', 'Réservations'],
    'clients'      => ['clients.php', 'Clients'],
    'hours'        => ['hours.php', 'Horaires'],
];
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title><?= e($pageTitle) ?> · Admin ELITE SOCCER</title>
    <link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="../assets/css/admin.css">
</head>
<body>
<header class="topbar">
    <a class="brand" href="index.php">ELITE <strong>SOCCER</strong> <small>Admin</small></a>
    <nav class="menu">
        <?php foreach ($menu as $key => [$href, $label]): ?>
            <a href="<?= e($href) ?>" class="<?= ($active ?? '') === $key ? 'active' : '' ?>"><?= e($label) ?></a>
        <?php endforeach; ?>
    </nav>
    <form method="post" action="logout.php" class="logout">
        <?= csrf_field() ?>
        <button type="submit" title="Connecté : <?= e($_SESSION['admin_user'] ?? '') ?>">Déconnexion</button>
    </form>
</header>
<main class="page">
    <?php foreach (take_flashes() as $f): ?>
        <div class="flash flash-<?= e($f['type']) ?>" role="status"><?= e($f['message']) ?></div>
    <?php endforeach; ?>
