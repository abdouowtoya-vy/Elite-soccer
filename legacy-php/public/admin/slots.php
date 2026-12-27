<?php
/**
 * GET /admin/slots.php?date=AAAA-MM-JJ
 * Créneaux détaillés pour le formulaire admin (authentification requise).
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';

if (!is_admin()) {
    json_response(['error' => 'Non autorisé.'], 401);
    exit;
}

$date = parse_date($_GET['date'] ?? null);
if ($date === null) {
    json_response(['error' => 'Date invalide.'], 422);
    exit;
}

json_response(['slots' => Booking::slotsForDate($date, true)]);
