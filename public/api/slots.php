<?php
/**
 * GET /api/slots.php?date=AAAA-MM-JJ
 * Retourne les créneaux d'une date et leur état (free | booked | past).
 * Aucune donnée personnelle n'est exposée.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_response(['error' => t('err.method')], 405);
    exit;
}

$date = parse_date($_GET['date'] ?? null);
if ($date === null) {
    json_response(['error' => t('err.date')], 422);
    exit;
}

if (!Booking::isDateInPublicWindow($date)) {
    json_response(['error' => t('err.date_window', ['days' => (int) config('app.days_ahead', 30)])], 422);
    exit;
}

try {
    json_response([
        'date'      => $date->format('Y-m-d'),
        'dateLabel' => format_date_local($date->format('Y-m-d')),
        'slots'     => Booking::slotsForDate($date),
    ]);
} catch (Throwable $e) {
    error_log('[slots] ' . $e->getMessage());
    json_response(['error' => t('err.unavailable')], 500);
}
