<?php
/**
 * Ajout (sans id) ou modification (?id=) d'une réservation.
 * Les mêmes garanties anti-doublon que la réservation en ligne s'appliquent.
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';
require_admin();

$id = (int) ($_GET['id'] ?? 0);
$existing = $id ? Booking::find($id) : null;
if ($id && !$existing) {
    flash('error', 'Réservation introuvable.');
    redirect('reservations.php');
}
$isEdit = $existing !== null;

// Valeurs du formulaire : réservation existante, ou pré-remplissage via l'URL.
$values = [
    'name'   => $existing['name'] ?? '',
    'phone'  => isset($existing['phone']) ? format_phone($existing['phone']) : '',
    'date'   => $existing['reservation_date'] ?? (parse_date($_GET['date'] ?? null)?->format('Y-m-d') ?? date('Y-m-d')),
    'time'   => isset($existing['start_time']) ? hm($existing['start_time']) : (string) ($_GET['time'] ?? ''),
    'notes'  => $existing['notes'] ?? '',
    'status' => $existing['status'] ?? 'confirmed',
];
$error = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf();

    foreach (array_keys($values) as $key) {
        $values[$key] = trim((string) ($_POST[$key] ?? $values[$key]));
    }
    $values['status'] = $values['status'] === 'cancelled' ? 'cancelled' : 'confirmed';
    $notes = mb_substr($values['notes'], 0, 255);

    try {
        [$name, $phone, $date, $time] = Booking::validateInput(
            $values['name'], $values['phone'], $values['date'], $values['time']
        );

        // Un nouveau créneau doit exister dans les horaires d'ouverture.
        $slotChanged = !$isEdit
            || $date->format('Y-m-d') !== $existing['reservation_date']
            || $time !== hm($existing['start_time']);
        if ($slotChanged && !Booking::slotExists($date, $time)) {
            throw new BookingValidationException('Ce créneau ne fait pas partie des horaires d’ouverture de ce jour.');
        }

        if ($isEdit) {
            Booking::update($id, $name, $phone, $date, $time, $values['status'], $notes);
            flash('success', 'Réservation modifiée.');
        } else {
            Booking::create($name, $phone, $date, $time, 'admin', $notes);
            flash('success', 'Réservation ajoutée.');
        }
        redirect('index.php?date=' . $date->format('Y-m-d'));
    } catch (BookingValidationException $e) {
        $error = $e->getMessage();
    } catch (SlotTakenException $e) {
        $error = $e->getMessage();
    }
}

// Créneaux de la date affichée, pour la liste déroulante.
$dateObj = parse_date($values['date']) ?? new DateTimeImmutable('today');
$slots = Booking::slotsForDate($dateObj, true);

$pageTitle = $isEdit ? 'Modifier la réservation' : 'Nouvelle réservation';
$active = 'reservations';
require ROOT_DIR . '/src/views/admin_header.php';
?>

<div class="page-head">
    <h1><?= e($pageTitle) ?></h1>
    <a class="btn btn-light" href="reservations.php">← Retour</a>
</div>

<?php if ($error): ?>
    <div class="flash flash-error" role="alert"><?= e($error) ?></div>
<?php endif; ?>

<form method="post" class="card form-grid" id="reservation-form" data-exclude="<?= $isEdit ? (int) $id : '' ?>">
    <?= csrf_field() ?>

    <label>Nom du client
        <input name="name" value="<?= e($values['name']) ?>" required maxlength="80">
    </label>

    <label>Téléphone / WhatsApp (mauritanien)
        <input name="phone" type="tel" value="<?= e($values['phone']) ?>" required maxlength="20" placeholder="22 33 44 55">
    </label>

    <label>Date
        <input name="date" type="date" id="res-date" value="<?= e($values['date']) ?>" required>
    </label>

    <label>Heure
        <select name="time" id="res-time" required>
            <option value="">— Choisir —</option>
            <?php foreach ($slots as $s): ?>
                <?php
                $mine = $isEdit && $s['status'] === 'booked' && $s['reservation']['id'] === $id;
                $taken = $s['status'] === 'booked' && !$mine;
                $label = $s['time'] . ($s['night'] ? ' (nuit)' : '')
                    . ($taken ? ' — occupé : ' . $s['reservation']['name'] : '')
                    . ($s['status'] === 'past' ? ' — passé' : '');
                ?>
                <option value="<?= e($s['time']) ?>" <?= $taken ? 'disabled' : '' ?> <?= $values['time'] === $s['time'] ? 'selected' : '' ?>><?= e($label) ?></option>
            <?php endforeach; ?>
        </select>
        <small class="muted" id="res-time-help"><?= $slots ? '' : 'Fermé ce jour-là.' ?></small>
    </label>

    <?php if ($isEdit): ?>
        <label>Statut
            <select name="status">
                <option value="confirmed" <?= $values['status'] === 'confirmed' ? 'selected' : '' ?>>Confirmée</option>
                <option value="cancelled" <?= $values['status'] === 'cancelled' ? 'selected' : '' ?>>Annulée</option>
            </select>
        </label>
    <?php endif; ?>

    <label class="full">Notes internes (facultatif)
        <input name="notes" value="<?= e($values['notes']) ?>" maxlength="255" placeholder="Ex. payé d’avance, tournoi…">
    </label>

    <div class="full form-actions">
        <button type="submit" class="btn btn-primary"><?= $isEdit ? 'Enregistrer' : 'Ajouter la réservation' ?></button>
    </div>
</form>

<?php if ($isEdit): ?>
    <p class="muted small">
        Créée le <?= e((new DateTimeImmutable($existing['created_at']))->format('d/m/Y à H:i')) ?>
        (<?= $existing['source'] === 'online' ? 'en ligne' : 'par l’administrateur' ?>).
        <?php if ($existing['status'] === 'cancelled' && $existing['cancelled_by'] === 'client'): ?>
            <br>Annulée en ligne par le client.
        <?php endif; ?>
    </p>
<?php endif; ?>

<?php require ROOT_DIR . '/src/views/admin_footer.php'; ?>
