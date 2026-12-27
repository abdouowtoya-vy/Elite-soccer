/**
 * ELITE SOCCER — Interactions de l'espace admin
 *  - confirmation avant annulation
 *  - envoi automatique du sélecteur de date du tableau de bord
 *  - mise à jour des créneaux du formulaire quand la date change
 */
(() => {
    'use strict';

    // Confirmation avant une action destructive (formulaires data-confirm).
    document.querySelectorAll('form[data-confirm]').forEach((form) => {
        form.addEventListener('submit', (e) => {
            if (!window.confirm(form.dataset.confirm)) e.preventDefault();
        });
    });

    // Tableau de bord : changer de date recharge le planning.
    document.querySelectorAll('input[data-autosubmit]').forEach((input) => {
        input.addEventListener('change', () => input.form.submit());
    });

    // Formulaire de réservation : recharge la liste des heures pour la date choisie.
    const form = document.getElementById('reservation-form');
    if (!form) return;

    const dateInput = document.getElementById('res-date');
    const timeSelect = document.getElementById('res-time');
    const help = document.getElementById('res-time-help');
    const excludeId = Number(form.dataset.exclude || 0);

    dateInput.addEventListener('change', async () => {
        if (!dateInput.value) return;
        const previous = timeSelect.value;
        timeSelect.disabled = true;
        help.textContent = 'Chargement…';

        try {
            const res = await fetch(`slots.php?date=${encodeURIComponent(dateInput.value)}`, { headers: { Accept: 'application/json' } });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erreur');

            timeSelect.replaceChildren(new Option('— Choisir —', ''));
            data.slots.forEach((slot) => {
                const mine = slot.reservation && slot.reservation.id === excludeId;
                const taken = slot.status === 'booked' && !mine;
                let label = slot.time + (slot.night ? ' (nuit)' : '');
                if (taken) label += ` — occupé : ${slot.reservation.name}`;
                if (slot.status === 'past') label += ' — passé';

                const opt = new Option(label, slot.time, false, slot.time === previous && !taken);
                opt.disabled = taken;
                timeSelect.add(opt);
            });
            help.textContent = data.slots.length ? '' : 'Fermé ce jour-là.';
        } catch {
            help.textContent = 'Impossible de charger les créneaux.';
        } finally {
            timeSelect.disabled = false;
        }
    });
})();
