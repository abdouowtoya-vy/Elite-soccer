<?php
/**
 * Informations clients : coordonnées, nombre de réservations, dernière venue.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';
require_admin();

const CLIENTS_PER_PAGE = 30;

$q = trim((string) ($_GET['q'] ?? ''));
$page = max(1, (int) ($_GET['page'] ?? 1));

$where = '';
$params = [];
if ($q !== '') {
    $where = 'WHERE c.name LIKE ? OR c.phone LIKE ?';
    $like = '%' . addcslashes($q, '%_\\') . '%';
    $digits = preg_replace('/\D+/', '', $q);
    $params = [$like, $digits !== '' ? '%' . $digits . '%' : $like];
}

$count = db()->prepare("SELECT COUNT(*) FROM customers c {$where}");
$count->execute($params);
$total = (int) $count->fetchColumn();
$pages = max(1, (int) ceil($total / CLIENTS_PER_PAGE));
$page = min($page, $pages);
$offset = ($page - 1) * CLIENTS_PER_PAGE;

$stmt = db()->prepare(
    "SELECT c.id, c.name, c.phone, c.created_at,
            SUM(r.status = 'confirmed')  AS confirmed_count,
            SUM(r.status = 'cancelled')  AS cancelled_count,
            MAX(CASE WHEN r.status = 'confirmed' AND r.reservation_date <= CURDATE() THEN r.reservation_date END) AS last_visit,
            MIN(CASE WHEN r.status = 'confirmed' AND r.reservation_date >= CURDATE() THEN r.reservation_date END) AS next_visit
       FROM customers c
       LEFT JOIN reservations r ON r.customer_id = c.id
       {$where}
      GROUP BY c.id
      ORDER BY confirmed_count DESC, c.name
      LIMIT " . CLIENTS_PER_PAGE . " OFFSET {$offset}"
);
$stmt->execute($params);
$clients = $stmt->fetchAll();

$fmt = static fn(?string $d): string => $d ? (new DateTimeImmutable($d))->format('d/m/Y') : '—';

$pageTitle = 'Clients';
$active = 'clients';
require ROOT_DIR . '/src/views/admin_header.php';
?>

<h1>Clients</h1>

<form method="get" class="card filters">
    <label class="grow">Recherche <input type="search" name="q" value="<?= e($q) ?>" placeholder="Nom ou téléphone"></label>
    <button class="btn btn-primary" type="submit">Rechercher</button>
    <?php if ($q !== ''): ?><a class="btn btn-light" href="clients.php">Réinitialiser</a><?php endif; ?>
</form>

<section class="card">
    <p class="muted"><?= $total ?> client(s)</p>
    <?php if (!$clients): ?>
        <p class="empty">Aucun client trouvé.</p>
    <?php else: ?>
        <div class="table-wrap">
        <table class="table">
            <thead><tr><th>Nom</th><th>Téléphone / WhatsApp</th><th>Réservations</th><th>Annulées</th><th>Dernière venue</th><th>Prochaine</th><th>Client depuis</th><th></th></tr></thead>
            <tbody>
            <?php foreach ($clients as $c): ?>
                <tr>
                    <td data-label="Nom"><strong><?= e($c['name']) ?></strong></td>
                    <td data-label="Téléphone">
                        <a href="tel:+<?= e($c['phone']) ?>"><?= e(format_phone($c['phone'])) ?></a>
                        · <a href="https://wa.me/<?= e($c['phone']) ?>" target="_blank" rel="noopener">WhatsApp</a>
                    </td>
                    <td data-label="Réservations"><?= (int) $c['confirmed_count'] ?></td>
                    <td data-label="Annulées"><?= (int) $c['cancelled_count'] ?></td>
                    <td data-label="Dernière venue"><?= e($fmt($c['last_visit'])) ?></td>
                    <td data-label="Prochaine"><?= e($fmt($c['next_visit'])) ?></td>
                    <td data-label="Client depuis"><?= e($fmt($c['created_at'])) ?></td>
                    <td class="actions"><a class="btn btn-light btn-sm" href="reservations.php?q=<?= e(urlencode($c['phone'])) ?>">Historique</a></td>
                </tr>
            <?php endforeach; ?>
            </tbody>
        </table>
        </div>
    <?php endif; ?>

    <?php if ($pages > 1): ?>
        <nav class="pagination" aria-label="Pagination">
            <?php if ($page > 1): ?><a class="btn btn-light btn-sm" href="?<?= e(http_build_query(['q' => $q, 'page' => $page - 1])) ?>">‹ Précédent</a><?php endif; ?>
            <span>Page <?= $page ?> / <?= $pages ?></span>
            <?php if ($page < $pages): ?><a class="btn btn-light btn-sm" href="?<?= e(http_build_query(['q' => $q, 'page' => $page + 1])) ?>">Suivant ›</a><?php endif; ?>
        </nav>
    <?php endif; ?>
</section>

<?php require ROOT_DIR . '/src/views/admin_footer.php'; ?>
