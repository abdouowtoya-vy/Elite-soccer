<?php
/**
 * Tableau de réservations réutilisé par le tableau de bord et la liste.
 * Variables attendues : $rows (array), $return (URL de retour), $showDate (bool).
 */
$waLabels = [
    'sent'     => ['✓', 'Notification WhatsApp envoyée'],
    'failed'   => ['✗', 'Échec de la notification WhatsApp'],
    'pending'  => ['…', 'Notification en cours'],
    'disabled' => ['–', 'Notifications WhatsApp désactivées'],
    'none'     => ['', ''],
];
?>
<div class="table-wrap">
<table class="table">
    <thead>
    <tr>
        <?php if ($showDate): ?><th>Date</th><?php endif; ?>
        <th>Heure</th>
        <th>Client</th>
        <th>Téléphone</th>
        <th>Origine</th>
        <th>Statut</th>
        <th class="actions-col">Actions</th>
    </tr>
    </thead>
    <tbody>
    <?php foreach ($rows as $r): ?>
        <?php [$waIcon, $waTitle] = $waLabels[$r['whatsapp_status']] ?? ['', '']; ?>
        <tr class="<?= $r['status'] === 'cancelled' ? 'is-cancelled' : '' ?>">
            <?php if ($showDate): ?><td data-label="Date"><?= e((new DateTimeImmutable($r['reservation_date']))->format('d/m/Y')) ?></td><?php endif; ?>
            <td data-label="Heure"><strong><?= e(hm($r['start_time'])) ?></strong></td>
            <td data-label="Client">
                <span class="cell-stack">
                    <span class="client-name"><?= e($r['name']) ?></span>
                    <?php if (!empty($r['notes'])): ?><small class="muted"><?= e($r['notes']) ?></small><?php endif; ?>
                </span>
            </td>
            <td data-label="Téléphone">
                <a href="https://wa.me/<?= e($r['phone']) ?>" target="_blank" rel="noopener"><?= e(format_phone($r['phone'])) ?></a>
            </td>
            <td data-label="Origine">
                <?= ['online' => 'En ligne', 'admin' => 'Admin', 'subscription' => 'Abonnement'][$r['source']] ?? e($r['source']) ?>
                <?php if ($waIcon !== ''): ?>
                    <span class="wa wa-<?= e($r['whatsapp_status']) ?>" title="<?= e($waTitle) ?>">WA <?= e($waIcon) ?></span>
                <?php endif; ?>
            </td>
            <td data-label="Statut">
                <span class="status status-<?= e($r['status']) ?>"><?= $r['status'] === 'confirmed' ? 'Confirmée' : (($r['cancelled_by'] ?? '') === 'client' ? 'Annulée par le client' : 'Annulée') ?></span>
            </td>
            <td class="actions">
                <a class="btn btn-light btn-sm" href="reservation_form.php?id=<?= (int) $r['id'] ?>">Modifier</a>
                <?php if ($r['status'] === 'confirmed'): ?>
                    <form method="post" action="reservation_cancel.php" data-confirm="Annuler cette réservation ?">
                        <?= csrf_field() ?>
                        <input type="hidden" name="id" value="<?= (int) $r['id'] ?>">
                        <input type="hidden" name="return" value="<?= e($return) ?>">
                        <button type="submit" class="btn btn-danger btn-sm">Annuler</button>
                    </form>
                <?php endif; ?>
            </td>
        </tr>
    <?php endforeach; ?>
    </tbody>
</table>
</div>
