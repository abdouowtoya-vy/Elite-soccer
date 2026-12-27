<?php
/**
 * Abonnements : demandes en attente (à valider après paiement), abonnements
 * actifs, refusés et arrêtés.
 *
 * Valider = créer en une fois toutes les réservations des 4 semaines.
 * Arrêter = annuler les réservations à venir de l'abonnement.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';
require_admin();

// --- Actions (POST + CSRF) ----------------------------------------------
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf();
    $id = (int) ($_POST['id'] ?? 0);
    $action = (string) ($_POST['action'] ?? '');
    $sub = $id ? Subscription::find($id) : null;

    if ($sub === null) {
        flash('error', 'Abonnement introuvable.');
    } elseif ($action === 'validate') {
        try {
            $conflicts = Subscription::validate($id);
            if ($conflicts) {
                flash('error', 'Validation impossible, ces créneaux ne sont plus libres : ' . implode(' ; ', $conflicts)
                    . '. Contactez le client pour changer ses créneaux, ou refusez la demande.');
            } else {
                flash('success', 'Abonnement validé : les réservations des 4 semaines sont créées pour ' . $sub['name'] . '.');
            }
        } catch (BookingValidationException $e) {
            flash('error', $e->getMessage());
        }
    } elseif ($action === 'reject') {
        Subscription::reject($id);
        flash('success', 'Demande refusée.');
    } elseif ($action === 'cancel') {
        $n = Subscription::cancel($id);
        flash('success', "Abonnement arrêté : {$n} réservation(s) à venir annulée(s).");
    }

    $status = (string) ($_POST['status_filter'] ?? '');
    redirect('subscriptions.php' . ($status !== '' ? '?status=' . rawurlencode($status) : ''));
}

// --- Liste --------------------------------------------------------------
$statuses = [
    'pending'   => 'En attente',
    'active'    => 'Actifs',
    'rejected'  => 'Refusés',
    'cancelled' => 'Arrêtés',
];
$status = array_key_exists($_GET['status'] ?? '', $statuses) ? $_GET['status'] : '';

$sql = 'SELECT s.*, c.name, c.phone,
               (SELECT COUNT(*) FROM reservations r WHERE r.subscription_id = s.id AND r.status = "confirmed" AND r.reservation_date >= CURDATE()) AS upcoming
          FROM subscriptions s JOIN customers c ON c.id = s.customer_id';
$params = [];
if ($status !== '') {
    $sql .= ' WHERE s.status = ?';
    $params[] = $status;
}
$sql .= ' ORDER BY s.status = "pending" DESC, s.created_at DESC LIMIT 200';
$stmt = db()->prepare($sql);
$stmt->execute($params);
$rows = $stmt->fetchAll();

$counts = array_fill_keys(array_keys($statuses), 0);
foreach (db()->query('SELECT status, COUNT(*) n FROM subscriptions GROUP BY status') as $c) {
    $counts[$c['status']] = (int) $c['n'];
}

$badge = [
    'pending'   => ['status-pending', 'En attente'],
    'active'    => ['status-confirmed', 'Actif'],
    'rejected'  => ['status-cancelled', 'Refusé'],
    'cancelled' => ['status-cancelled', 'Arrêté'],
];

$pageTitle = 'Abonnements';
$active = 'subscriptions';
require ROOT_DIR . '/src/views/admin_header.php';
?>

<h1>Abonnements</h1>

<nav class="tabs" aria-label="Filtrer par statut">
    <a href="subscriptions.php" class="<?= $status === '' ? 'active' : '' ?>">Tous</a>
    <?php foreach ($statuses as $key => $label): ?>
        <a href="?status=<?= e($key) ?>" class="<?= $status === $key ? 'active' : '' ?>"><?= e($label) ?> <span class="count"><?= $counts[$key] ?></span></a>
    <?php endforeach; ?>
</nav>

<?php if ($counts['pending'] > 0 && $status !== 'pending'): ?>
    <div class="flash flash-info"><?= $counts['pending'] ?> demande(s) en attente de validation.</div>
<?php endif; ?>

<?php if (!$rows): ?>
    <section class="card"><p class="empty">Aucun abonnement pour le moment.</p></section>
<?php endif; ?>

<?php foreach ($rows as $s): ?>
    <?php
    $slots = Subscription::slotsOf((int) $s['id']);
    $start = new DateTimeImmutable($s['start_date']);
    $end = $start->modify('+' . ((int) $s['weeks'] * 7 - 1) . ' days');
    [$badgeClass, $badgeLabel] = $badge[$s['status']];
    ?>
    <section class="card sub-card <?= $s['status'] === 'pending' ? 'is-pending' : '' ?>">
        <div class="card-head">
            <h2>N°<?= (int) $s['id'] ?> — <?= e($s['name']) ?> <span class="status <?= e($badgeClass) ?>"><?= e($badgeLabel) ?></span></h2>
            <span class="muted small">Demandé le <?= e((new DateTimeImmutable($s['created_at']))->format('d/m/Y à H:i')) ?></span>
        </div>

        <dl class="sub-details">
            <div><dt>Téléphone</dt><dd><a href="https://wa.me/<?= e($s['phone']) ?>" target="_blank" rel="noopener"><?= e(format_phone($s['phone'])) ?></a></dd></div>
            <div><dt>Formule</dt><dd><?= (int) $s['hours_per_week'] ?> h / semaine — <strong><?= e(number_format((int) $s['price'], 0, ',', ' ')) ?> MRU</strong> / mois</dd></div>
            <div><dt>Période</dt><dd><?= e($start->format('d/m/Y')) ?> → <?= e($end->format('d/m/Y')) ?> (<?= (int) $s['weeks'] ?> semaines)</dd></div>
            <div><dt>Créneaux</dt><dd>
                <?php foreach ($slots as $slot): ?>
                    <span class="slot-chip"><?= e(weekday_name($slot['weekday'])) ?> <?= e($slot['time']) ?></span>
                <?php endforeach; ?>
            </dd></div>
            <?php if ($s['status'] === 'active'): ?>
                <div><dt>Réservations à venir</dt><dd><?= (int) $s['upcoming'] ?> — <a href="reservations.php?q=<?= e(urlencode($s['phone'])) ?>">voir le planning du client</a></dd></div>
            <?php endif; ?>
        </dl>

        <div class="actions sub-actions">
            <?php if ($s['status'] === 'pending'): ?>
                <form method="post" data-confirm="Valider l’abonnement de <?= e($s['name']) ?> ? Les <?= (int) $s['hours_per_week'] * (int) $s['weeks'] ?> réservations des <?= (int) $s['weeks'] ?> semaines seront créées.">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int) $s['id'] ?>">
                    <input type="hidden" name="action" value="validate">
                    <input type="hidden" name="status_filter" value="<?= e($status) ?>">
                    <button type="submit" class="btn btn-primary">✓ Valider (paiement reçu)</button>
                </form>
                <form method="post" data-confirm="Refuser la demande de <?= e($s['name']) ?> ?">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int) $s['id'] ?>">
                    <input type="hidden" name="action" value="reject">
                    <input type="hidden" name="status_filter" value="<?= e($status) ?>">
                    <button type="submit" class="btn btn-danger">Refuser</button>
                </form>
            <?php elseif ($s['status'] === 'active'): ?>
                <form method="post" data-confirm="Arrêter l’abonnement de <?= e($s['name']) ?> ? Ses réservations à venir seront annulées.">
                    <?= csrf_field() ?>
                    <input type="hidden" name="id" value="<?= (int) $s['id'] ?>">
                    <input type="hidden" name="action" value="cancel">
                    <input type="hidden" name="status_filter" value="<?= e($status) ?>">
                    <button type="submit" class="btn btn-danger">Arrêter l’abonnement</button>
                </form>
            <?php endif; ?>
        </div>
    </section>
<?php endforeach; ?>

<?php require ROOT_DIR . '/src/views/admin_footer.php'; ?>
