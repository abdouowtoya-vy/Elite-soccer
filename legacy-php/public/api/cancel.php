<?php
/**
 * POST /api/cancel.php  (corps JSON)
 * { csrf, id, token }
 *
 * Annulation d'une réservation par le client, depuis l'appareil qui a
 * réservé (la clé secrète est gardée dans son navigateur). Le créneau
 * redevient libre et le responsable est prévenu sur WhatsApp.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    json_response(['error' => t('err.method')], 405);
    exit;
}

$input = json_decode(file_get_contents('php://input') ?: '', true);
if (!is_array($input)) {
    json_response(['error' => t('err.request')], 400);
    exit;
}
if (!csrf_valid($input['csrf'] ?? null)) {
    json_response(['error' => t('err.session')], 419);
    exit;
}

try {
    $r = Booking::cancelByClient((int) ($input['id'] ?? 0), (string) ($input['token'] ?? ''));
} catch (BookingValidationException $e) {
    json_response(['error' => $e->getMessage()], 422);
    exit;
} catch (Throwable $e) {
    error_log('[cancel] ' . $e->getMessage());
    json_response(['error' => t('err.server')], 500);
    exit;
}

$ymd = $r['reservation_date'];
$time = hm($r['start_time']);

// Réponse immédiate, puis notification WhatsApp (comme pour book.php).
ignore_user_abort(true);
ob_start();
json_response([
    'ok'          => true,
    'reservation' => [
        'id'        => (int) $r['id'],
        'date'      => $ymd,
        'dateLabel' => format_date_local($ymd),
        'time'      => $time,
    ],
]);
header('Content-Length: ' . ob_get_length());
header('Connection: close');
ob_end_flush();
flush();
session_write_close();
if (function_exists('fastcgi_finish_request')) {
    fastcgi_finish_request();
}

try {
    WhatsApp::notifyCancellation($r['name'], $r['phone'], $ymd, $time);
} catch (Throwable $e) {
    error_log('[cancel/whatsapp] ' . $e->getMessage());
}
