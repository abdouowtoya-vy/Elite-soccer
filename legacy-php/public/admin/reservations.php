<?php
/**
 * Liste de toutes les réservations, avec filtres et pagination.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';
require_admin();

const PER_PAGE = 25;

// --- Filtres -----------------------------------------------------------
$from   = parse_date($_GET['from'] ?? null);
$to     = parse_date($_GET['to'] ?? null);
$status = in_array($_GET['status'] ?? '', ['confirmed', 'cancelled'], true) ? $_GET['status'] : '';
$q      = trim((string) ($_GET['q'] ?? ''));
$page   = max(1, (int) ($_GET['page'] ?? 1));

$where = [];
$params = [];
if ($from) { $where[] = 'r.reservation_date >= ?'; $params[] = $from->format('Y-m-d'); }
if ($to)   { $where[] = 'r.reservation_date <= ?'; $params[] = $to->format('Y-m-d'); }
if ($status !== '') { $where[] = 'r.status = ?'; $params[] = $status; }
if ($q !== '') {
    $where[] = '(c.name LIKE ? OR c.phone LIKE ?)';
    $like = '%' . addcslashes($q, '%_\\') . '%';
    $digits = preg_replace('/\D+/', '', $q);
    $params[] = $like;
    $params[] = $digits !== '' ? '%' . $digits . '%' : $like;
}
$whereSql = $where ? 'WHERE ' . implode(' AND ', $where) : '';

// --- Requêtes ----------------------------------------------------------
$countStmt = db()->prepare("SELECT COUNT(*) FROM reservations r JOIN customers c ON c.id = r.customer_id {$whereSql}");
$countStmt->execute($params);
$total = (int) $countStmt->fetchColumn();
$pages = max(1, (int) ceil($total / PER_PAGE));
$page = min($page, $pages);
$offset = ($page - 1) * PER_PAGE;

$stmt = db()->prepare(
    "SELECT r.id, r.reservation_date, r.start_time, r.status, r.source, r.notes, r.whatsapp_status, r.cancelled_by, c.name, c.phone
       FROM reservations r JOIN customers c ON c.id = r.customer_id
       {$whereSql}
      ORDER BY r.reservation_date DESC, r.start_time ASC
      LIMIT " . PER_PAGE . " OFFSET {$offset}"
);
$stmt->execute($params);
$rows = $stmt->fetchAll();

/** Conserve les filtres dans les liens de pagination. */
$query = static fn(array $extra): string => http_build_query(array_filter([
    'from'   => $from?->format('Y-m-d'),
    'to'     => $to?->format('Y-m-d'),
    'status' => $status,
    'q'      => $q,
] + $extra, static fn($v) => $v !== null && $v !== ''));

$pageTitle = 'Réservations';
$active = 'reservations';
require ROOT_DIR . '/src/views/admin_header.php';
?>

<div class="page-head">
    <h1>Réservations</h1>
    <a class="btn btn-primary" href="reservation_form.php">+ Nouvelle réservation</a>
</div>

<form method="get" class="card filters">
    <label>Du <input type="date" name="from" value="<?= e($from?->format('Y-m-d')) ?>"></label>
    <label>Au <input type="date" name="to" value="<?= e($to?->format('Y-m-d')) ?>"></label>
    <label>Statut
        <select name="status">
            <option value="">Tous</option>
            <option value="confirmed" <?= $status === 'confirmed' ? 'selected' : '' ?>>Confirmées</option>
            <option value="cancelled" <?= $status === 'cancelled' ? 'selected' : '' ?>>Annulées</option>
        </select>
    </label>
    <label class="grow">Recherche <input type="search" name="q" value="<?= e($q) ?>" placeholder="Nom ou téléphone"></label>
    <button class="btn btn-primary" type="submit">Filtrer</button>
    <a class="btn btn-light" href="reservations.php">Réinitialiser</a>
</form>

<section class="card">
    <p class="muted"><?= $total ?> réservation(s)</p>
    <?php if (!$rows): ?>
        <p class="empty">Aucune réservation ne correspond à ces critères.</p>
    <?php else: ?>
        <?php
        $showDate = true;
        $return = 'reservations.php' . (($qs = $query(['page' => $page > 1 ? $page : null])) ? '?' . $qs : '');
        require ROOT_DIR . '/src/views/admin_reservation_table.php';
        ?>
    <?php endif; ?>

    <?php if ($pages > 1): ?>
        <nav class="pagination" aria-label="Pagination">
            <?php if ($page > 1): ?><a class="btn btn-light btn-sm" href="?<?= e($query(['page' => $page - 1])) ?>">‹ Précédent</a><?php endif; ?>
            <span>Page <?= $page ?> / <?= $pages ?></span>
            <?php if ($page < $pages): ?><a class="btn btn-light btn-sm" href="?<?= e($query(['page' => $page + 1])) ?>">Suivant ›</a><?php endif; ?>
        </nav>
    <?php endif; ?>
</section>

<?php require ROOT_DIR . '/src/views/admin_footer.php'; ?>
