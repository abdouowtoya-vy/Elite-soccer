<?php
/**
 * POST /api/my_reservations.php  (corps JSON)
 * { csrf, items: [{ id, token }, …] }
 *
 * Retourne les réservations à venir du client, à partir des clés gardées
 * dans son navigateur au moment de la réservation. Un visiteur qui n'a
 * jamais réservé n'a aucune clé : la liste est vide et rien n'est affiché.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';

const MAX_ITEMS = 20;

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => t('err.method')], 405);
    exit;
}

$input = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($input) || !csrf_valid($input['csrf'] ?? null)) {
    json_response(['error' => t('err.request')], 400);
    exit;
}

$items = is_array($input['items'] ?? null) ? array_slice($input['items'], 0, MAX_ITEMS) : [];
$now = new DateTimeImmutable();
$result = [];

try {
    foreach ($items as $item) {
        $r = Booking::findForClient((int) ($item['id'] ?? 0), (string) ($item['token'] ?? ''));
        if ($r === null || $r['status'] !== 'confirmed') {
            continue; // inconnue ou annulée : le navigateur l'oubliera
        }
        $time = hm($r['start_time']);
        if (Booking::slotStart(new DateTimeImmutable($r['reservation_date']), $time) <= $now) {
            continue; // match commencé ou passé
        }
        $result[] = [
            'id'          => (int) $r['id'],
            'name'        => $r['name'],
            'date'        => $r['reservation_date'],
            'dateLabel'   => format_date_local($r['reservation_date']),
            'time'        => $time,
            'cancellable' => Booking::isCancellableByClient($r),
        ];
    }
} catch (Throwable $e) {
    error_log('[my_reservations] ' . $e->getMessage());
    json_response(['error' => t('err.unavailable')], 500);
    exit;
}

usort($result, static fn(array $a, array $b) => [$a['date'], $a['time']] <=> [$b['date'], $b['time']]);

json_response([
    'reservations' => $result,
    'cancelHours'  => (int) config('app.cancel_hours_before', 2),
]);
