<?php
/**
 * POST /api/subscribe.php  (corps JSON)
 * { csrf, name, phone, start, hours, slots: [{weekday, time}, …], website }
 *
 * Enregistre une demande d'abonnement « en attente », répond au client,
 * puis prévient le responsable sur WhatsApp. Rien n'est réservé tant que
 * le responsable n'a pas validé la demande dans l'admin.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';

const SUBSCRIBE_MAX_PER_HOUR = 5; // demandes par adresse IP et par heure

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
if (!empty($input['website'])) { // champ piège anti-robot
    json_response(['error' => t('err.refused')], 400);
    exit;
}

try {
    if (too_many_attempts('subscr', SUBSCRIBE_MAX_PER_HOUR, 60)) {
        json_response(['error' => t('err.sub_too_many')], 429);
        exit;
    }

    $sub = Subscription::request(
        (string) ($input['name'] ?? ''),
        (string) ($input['phone'] ?? ''),
        (string) ($input['start'] ?? ''),
        (int) ($input['hours'] ?? 0),
        is_array($input['slots'] ?? null) ? $input['slots'] : []
    );
    record_failed_attempt('subscr'); // compte les demandes, pour la limite ci-dessus
} catch (BookingValidationException $e) {
    json_response(['error' => $e->getMessage()], 422);
    exit;
} catch (Throwable $e) {
    error_log('[subscribe] ' . $e->getMessage());
    json_response(['error' => t('err.server')], 500);
    exit;
}

// Réponse immédiate, puis notification WhatsApp (comme pour book.php).
ignore_user_abort(true);
ob_start();
json_response([
    'ok'           => true,
    'subscription' => [
        'id'         => (int) $sub['id'],
        'name'       => $sub['name'],
        'hours'      => (int) $sub['hours_per_week'],
        'price'      => number_format((int) $sub['price'], 0, ',', ' '),
        'startLabel' => format_date_local($sub['start_date']),
        'slotsLabel' => Subscription::slotsLabel($sub['slots']),
    ],
], 201);
header('Content-Length: ' . ob_get_length());
header('Connection: close');
ob_end_flush();
flush();
session_write_close();
if (function_exists('fastcgi_finish_request')) {
    fastcgi_finish_request();
}

try {
    Subscription::setWhatsAppStatus((int) $sub['id'], WhatsApp::notifySubscriptionRequest($sub));
} catch (Throwable $e) {
    error_log('[subscribe/whatsapp] ' . $e->getMessage());
    Subscription::setWhatsAppStatus((int) $sub['id'], 'failed');
}
