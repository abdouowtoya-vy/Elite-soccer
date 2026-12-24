<?php
/**
 * Annulation d'une réservation (POST + CSRF). Le créneau redevient libre.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';
require_admin();

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    redirect('reservations.php');
}
require_csrf();

$id = (int) ($_POST['id'] ?? 0);
if ($id > 0 && Booking::find($id)) {
    Booking::cancel($id);
    flash('success', 'Réservation annulée. Le créneau est de nouveau disponible.');
} else {
    flash('error', 'Réservation introuvable.');
}

// Retour uniquement vers une page admin interne (pas de redirection ouverte).
$return = (string) ($_POST['return'] ?? '');
if (!preg_match('/^(index|reservations|clients)\.php(\?[\w=&%.\-+]*)?$/', $return)) {
    $return = 'reservations.php';
}
redirect($return);
