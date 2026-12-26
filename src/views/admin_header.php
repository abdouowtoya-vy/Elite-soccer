<?php
/**
 * En-tête commun des pages admin.
 * Variables attendues : $pageTitle (string), $active (string : clé du menu).
 */
$menu = [
    'dashboard'    => ['index.php', 'Tableau de bord'],
    'reservations' => ['reservations.php', 'Réservations'],
    'subscriptions' => ['subscriptions.php', 'Abonnements'],
    'clients'      => ['clients.php', 'Clients'],
    'hours'        => ['hours.php', 'Horaires'],
];
$pendingSubs = Subscription::pendingCount(); // pastille du menu
?>
<!DOCTYPE html>
<html lang="fr">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title><?= e($pageTitle) ?> · Admin ELITE SOCCER</title>
    <link rel="icon" href="../assets/img/favicon.svg" type="image/svg+xml">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <link rel="stylesheet" href="../assets/css/admin.css">
</head>
<body>
<header class="topbar">
    <a class="brand" href="index.php">ELITE <strong>SOCCER</strong> <small>Admin</small></a>
    <nav class="menu">
        <?php foreach ($menu as $key => [$href, $label]): ?>
            <a href="<?= e($href) ?>" class="<?= ($active ?? '') === $key ? 'active' : '' ?>"><?= e($label) ?><?php if ($key === 'subscriptions' && $pendingSubs > 0): ?> <span class="menu-badge" title="Demandes en attente"><?= $pendingSubs ?></span><?php endif; ?></a>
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
