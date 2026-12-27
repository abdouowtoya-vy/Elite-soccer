<?php
/**
 * GET /api/subscription_slots.php?start=AAAA-MM-JJ
 * Grille hebdomadaire de l'abonnement : pour chaque jour et chaque heure,
 * « free » si le créneau est libre les 4 semaines à partir de la date de
 * début, sinon « taken ». Aucune donnée personnelle n'est exposée.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    json_response(['error' => t('err.method')], 405);
    exit;
}

$start = parse_date($_GET['start'] ?? null);
if ($start === null || !Subscription::isStartInWindow($start)) {
    json_response(['error' => t('err.sub_start')], 422);
    exit;
}

try {
    $grid = Subscription::weeklyGrid($start);
    $grid['startLabel'] = format_date_local($grid['start']);
    $grid['endLabel'] = format_date_local($grid['end']);
    json_response($grid);
} catch (Throwable $e) {
    error_log('[subscription_slots] ' . $e->getMessage());
    json_response(['error' => t('err.unavailable')], 500);
}
