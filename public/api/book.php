<?php
/**
 * POST /api/book.php  (corps JSON)
 * { csrf, date, time, name, phone, website }
 *
 * Crée une réservation, répond immédiatement au client, puis envoie la
 * notification WhatsApp au responsable.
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

// Champ piège invisible : rempli uniquement par les robots.
if (!empty($input['website'])) {
    json_response(['error' => t('err.refused')], 400);
    exit;
}

try {
    [$name, $phone, $date, $time] = Booking::validateInput(
        (string) ($input['name'] ?? ''),
        (string) ($input['phone'] ?? ''),
        (string) ($input['date'] ?? ''),
        (string) ($input['time'] ?? '')
    );

    if (!Booking::isDateInPublicWindow($date)) {
        throw new BookingValidationException(t('err.date_closed'));
    }
    Booking::assertSlotOpen($date, $time);

    $created = Booking::create($name, $phone, $date, $time, 'online');
    $id = $created['id'];
} catch (BookingValidationException $e) {
    json_response(['error' => $e->getMessage()], 422);
    exit;
} catch (SlotTakenException $e) {
    json_response(['error' => t('err.slot_taken_public')], 409);
    exit;
} catch (Throwable $e) {
    error_log('[book] ' . $e->getMessage());
    json_response(['error' => t('err.server')], 500);
    exit;
}

$ymd = $date->format('Y-m-d');

// 1) Réponse immédiate au client.
ignore_user_abort(true);
ob_start();
json_response([
    'ok'          => true,
    'reservation' => [
        'id'        => $id,
        'name'      => $name,
        'date'      => $ymd,
        'dateLabel' => format_date_local($ymd),
        'time'      => $time,
        'cancelToken' => $created['token'], // gardée dans le navigateur, jamais affichée
        'cancelHours' => (int) config('app.cancel_hours_before', 2),
    ],
], 201);

// 2) Libère la connexion avant d'appeler l'API Meta, pour que le client
//    n'attende pas (PHP-FPM : fastcgi_finish_request ; Apache mod_php :
//    Content-Length + flush).
header('Content-Length: ' . ob_get_length());
header('Connection: close');
ob_end_flush();
flush();
session_write_close();
if (function_exists('fastcgi_finish_request')) {
    fastcgi_finish_request();
}

// 3) Notification WhatsApp au responsable. Un échec n'annule pas la réservation.
try {
    $status = WhatsApp::notifyNewReservation($name, $phone, $ymd, $time);
    Booking::setWhatsAppStatus($id, $status);
} catch (Throwable $e) {
    error_log('[book/whatsapp] ' . $e->getMessage());
    Booking::setWhatsAppStatus($id, 'failed');
}
