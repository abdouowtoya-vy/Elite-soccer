<?php
/**
 * Tableau de bord : chiffres du jour et planning d'une date
 * (créneaux libres / occupés, réservations de la journée).
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';
require_admin();

$today = new DateTimeImmutable('today');
$date = parse_date($_GET['date'] ?? null) ?? $today;
$ymd = $date->format('Y-m-d');
$isToday = $ymd === $today->format('Y-m-d');

$slots = Booking::slotsForDate($date, true);
$counts = array_count_values(array_column($slots, 'status')) + ['free' => 0, 'booked' => 0, 'past' => 0];

// Chiffres clés
$pdo = db();
$todayCount = (int) $pdo->query('SELECT COUNT(*) FROM reservations WHERE status = "confirmed" AND reservation_date = CURDATE()')->fetchColumn();
$weekCount = (int) $pdo->query('SELECT COUNT(*) FROM reservations WHERE status = "confirmed" AND reservation_date BETWEEN CURDATE() AND CURDATE() + INTERVAL 6 DAY')->fetchColumn();
$newOnline = (int) $pdo->query('SELECT COUNT(*) FROM reservations WHERE source = "online" AND created_at >= NOW() - INTERVAL 24 HOUR')->fetchColumn();
$todayFree = 0;
foreach ($isToday ? $slots : Booking::slotsForDate($today) as $s) {
    $todayFree += $s['status'] === 'free' ? 1 : 0;
}

// Réservations de la date affichée
$stmt = $pdo->prepare(
    'SELECT r.id, r.start_time, r.status, r.source, r.notes, r.whatsapp_status, r.cancelled_by, c.name, c.phone
       FROM reservations r JOIN customers c ON c.id = r.customer_id
      WHERE r.reservation_date = ?
      ORDER BY r.status = "cancelled", r.start_time'
);
$stmt->execute([$ymd]);
$dayReservations = $stmt->fetchAll();

$pageTitle = 'Tableau de bord';
$active = 'dashboard';
require ROOT_DIR . '/src/views/admin_header.php';
?>

<h1>Tableau de bord</h1>

<section class="stats">
    <div class="stat"><span><?= $todayCount ?></span>Réservations aujourd’hui</div>
    <div class="stat"><span><?= $todayFree ?></span>Créneaux encore libres aujourd’hui</div>
    <div class="stat"><span><?= $weekCount ?></span>Réservations sur 7 jours</div>
    <div class="stat"><span><?= $newOnline ?></span>Nouvelles réservations en ligne (24 h)</div>
</section>

<section class="card">
    <div class="card-head">
        <h2>Planning du <?= e(format_date_fr($ymd)) ?><?= $isToday ? ' <em class="badge">Aujourd’hui</em>' : '' ?></h2>
        <form method="get" class="inline-form">
            <a class="btn btn-light" href="?date=<?= e($date->modify('-1 day')->format('Y-m-d')) ?>" aria-label="Jour précédent">‹</a>
            <input type="date" name="date" value="<?= e($ymd) ?>" data-autosubmit>
            <a class="btn btn-light" href="?date=<?= e($date->modify('+1 day')->format('Y-m-d')) ?>" aria-label="Jour suivant">›</a>
            <?php if (!$isToday): ?><a class="btn btn-light" href="index.php">Aujourd’hui</a><?php endif; ?>
        </form>
    </div>

    <p class="muted">
        <?= $counts['booked'] ?> occupé(s) · <?= $counts['free'] ?> libre(s) · <?= $counts['past'] ?> passé(s) libre(s)
    </p>

    <?php if (!$slots): ?>
        <p class="empty">Le complexe est fermé ce jour-là (voir <a href="hours.php">Horaires</a>).</p>
    <?php else: ?>
        <div class="slot-grid">
            <?php foreach ($slots as $s): ?>
                <?php if ($s['status'] === 'booked'): ?>
                    <a class="slot slot-booked" href="reservation_form.php?id=<?= (int) $s['reservation']['id'] ?>">
                        <strong><?= e($s['time']) ?><?= !empty($s['night']) ? ' 🌙' : '' ?></strong>
                        <span><?= e($s['reservation']['name']) ?></span>
                        <?php if (!empty($s['outside'])): ?><small>hors horaires</small><?php endif; ?>
                    </a>
                <?php else: ?>
                    <a class="slot slot-<?= e($s['status']) ?>" href="reservation_form.php?date=<?= e($ymd) ?>&amp;time=<?= e($s['time']) ?>">
                        <strong><?= e($s['time']) ?><?= $s['night'] ? ' 🌙' : '' ?></strong>
                        <span><?= $s['status'] === 'free' ? 'Libre — ajouter' : 'Passé' ?></span>
                    </a>
                <?php endif; ?>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>
</section>

<section class="card">
    <div class="card-head">
        <h2>Réservations de la journée</h2>
        <a class="btn btn-primary" href="reservation_form.php?date=<?= e($ymd) ?>">+ Ajouter</a>
    </div>
    <?php if (!$dayReservations): ?>
        <p class="empty">Aucune réservation pour cette date.</p>
    <?php else: ?>
        <?php $rows = $dayReservations; $return = 'index.php?date=' . $ymd; $showDate = false; ?>
        <?php require ROOT_DIR . '/src/views/admin_reservation_table.php'; ?>
    <?php endif; ?>
</section>

<?php require ROOT_DIR . '/src/views/admin_footer.php'; ?>
