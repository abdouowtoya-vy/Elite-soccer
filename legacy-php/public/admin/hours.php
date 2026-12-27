<?php
/**
 * Gestion des horaires d'ouverture hebdomadaires.
 * Une heure de fermeture inférieure ou égale à l'ouverture signifie
 * « fermeture après minuit » (ex. 16:00 → 02:00).
 */

declare(strict_types=1);

require dirname(__DIR__, 2) . '/src/bootstrap.php';
require_admin();

$hours = Booking::openingHours();
$errors = [];

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    require_csrf();

    $updates = [];
    for ($d = 0; $d <= 6; $d++) {
        $isOpen = !empty($_POST['is_open'][$d]);
        $open = (string) ($_POST['open_time'][$d] ?? '');
        $close = (string) ($_POST['close_time'][$d] ?? '');

        // Les créneaux étant d'une heure pile, on impose des heures pleines.
        if (!preg_match('/^([01]\d|2[0-3]):00$/', $open) || !preg_match('/^([01]\d|2[0-3]):00$/', $close)) {
            $errors[] = weekday_name($d) . ' : utilisez des heures pleines (ex. 16:00).';
        } elseif ($isOpen && $open === $close) {
            $errors[] = weekday_name($d) . ' : l’heure de fermeture doit différer de l’ouverture.';
        }
        $updates[$d] = [$isOpen ? 1 : 0, $open . ':00', $close . ':00'];

        // Réaffiche les valeurs saisies en cas d'erreur.
        $hours[$d] = ['weekday' => $d, 'is_open' => $isOpen ? 1 : 0, 'open_time' => $open, 'close_time' => $close];
    }

    if (!$errors) {
        $stmt = db()->prepare('UPDATE opening_hours SET is_open = ?, open_time = ?, close_time = ? WHERE weekday = ?');
        foreach ($updates as $d => [$isOpen, $open, $close]) {
            $stmt->execute([$isOpen, $open, $close, $d]);
        }
        flash('success', 'Horaires enregistrés. Les réservations existantes ne sont pas modifiées.');
        redirect('hours.php');
    }
}

// Ordre d'affichage : lundi → dimanche.
$order = [1, 2, 3, 4, 5, 6, 0];

$pageTitle = 'Horaires d’ouverture';
$active = 'hours';
require ROOT_DIR . '/src/views/admin_header.php';
?>

<h1>Horaires d’ouverture</h1>

<?php foreach ($errors as $err): ?>
    <div class="flash flash-error" role="alert"><?= e($err) ?></div>
<?php endforeach; ?>

<form method="post" class="card">
    <?= csrf_field() ?>
    <p class="muted">Créneaux d’une heure. Si la fermeture est plus tôt que l’ouverture, le complexe ferme après minuit (les créneaux de nuit restent rattachés à la journée).</p>

    <div class="table-wrap">
    <table class="table hours-table">
        <thead><tr><th>Jour</th><th>Ouvert</th><th>Ouverture</th><th>Fermeture</th><th>Créneaux</th></tr></thead>
        <tbody>
        <?php foreach ($order as $d): $h = $hours[$d]; ?>
            <?php
            $o = Booking::toMinutes($h['open_time']);
            $c = Booking::toMinutes($h['close_time']);
            $nb = intdiv(($c <= $o ? $c + 1440 : $c) - $o, Booking::SLOT_MINUTES);
            ?>
            <tr>
                <td data-label="Jour"><strong><?= e(weekday_name($d)) ?></strong></td>
                <td data-label="Ouvert">
                    <label class="switch">
                        <input type="checkbox" name="is_open[<?= $d ?>]" value="1" <?= (int) $h['is_open'] ? 'checked' : '' ?>>
                        <span></span>
                    </label>
                </td>
                <td data-label="Ouverture"><input type="time" step="3600" name="open_time[<?= $d ?>]" value="<?= e(hm($h['open_time'])) ?>" required></td>
                <td data-label="Fermeture"><input type="time" step="3600" name="close_time[<?= $d ?>]" value="<?= e(hm($h['close_time'])) ?>" required></td>
                <td data-label="Créneaux"><?= (int) $h['is_open'] ? $nb . ($c <= $o ? ' (après minuit)' : '') : 'Fermé' ?></td>
            </tr>
        <?php endforeach; ?>
        </tbody>
    </table>
    </div>

    <div class="form-actions">
        <button type="submit" class="btn btn-primary">Enregistrer les horaires</button>
    </div>
</form>

<?php require ROOT_DIR . '/src/views/admin_footer.php'; ?>
