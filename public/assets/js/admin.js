/**
 * ELITE SOCCER — Interactions de l'espace admin
 *  - confirmation avant annulation
 *  - envoi automatique du sélecteur de date du tableau de bord
 *  - mise à jour des créneaux du formulaire quand la date change
 *  - activation des notifications Web Push (tableau de bord)
 */
(() => {
    'use strict';

    // Mobile : le menu défile horizontalement ; on montre la page active.
    const activeLink = document.querySelector('.menu a.active');
    const menu = activeLink && activeLink.parentElement;
    if (menu && menu.scrollWidth > menu.clientWidth) {
        menu.scrollLeft = activeLink.offsetLeft - (menu.clientWidth - activeLink.offsetWidth) / 2;
    }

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

    // Notifications Web Push (gratuites) sur le téléphone du responsable.
    (() => {
        const card = document.getElementById('push-card');
        if (!card || !card.dataset.vapid) return;
        const status = document.getElementById('push-status');
        const enableBtn = document.getElementById('push-enable');
        const disableBtn = document.getElementById('push-disable');
        const iosHelp = document.getElementById('push-ios-help');
        const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

        if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
            if (isIOS && !standalone) iosHelp.hidden = false;
            else status.textContent = 'Ce navigateur ne permet pas les notifications.';
            return;
        }
        const keyBytes = (b64) => {
            const s = atob((b64 + '==='.slice((b64.length + 3) % 4)).replace(/-/g, '+').replace(/_/g, '/'));
            return Uint8Array.from(s, (c) => c.charCodeAt(0));
        };
        const send = (action, subscription) => fetch('/api/admin/push', {
            method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
            body: JSON.stringify({ csrf: card.dataset.csrf, action, subscription }),
        }).then((r) => { if (!r.ok) throw new Error(String(r.status)); });

        const refresh = async () => {
            const reg = await navigator.serviceWorker.register('/sw.js');
            const sub = await reg.pushManager.getSubscription();
            enableBtn.hidden = !!sub;
            disableBtn.hidden = !sub;
            if (sub) status.textContent = 'Notifications activées sur ce téléphone.';
            else if (Notification.permission === 'denied') status.textContent = 'Notifications bloquées : autorisez-les dans les réglages du navigateur.';
            return reg;
        };

        enableBtn.addEventListener('click', async () => {
            enableBtn.disabled = true;
            try {
                if ((await Notification.requestPermission()) !== 'granted') throw new Error('refus');
                const reg = await navigator.serviceWorker.ready;
                const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(card.dataset.vapid) });
                await send('subscribe', sub.toJSON());
            } catch {
                status.textContent = 'Activation impossible. Vérifiez l’autorisation des notifications.';
            } finally {
                enableBtn.disabled = false;
                refresh().catch(() => {});
            }
        });
        disableBtn.addEventListener('click', async () => {
            const reg = await navigator.serviceWorker.ready;
            const sub = await reg.pushManager.getSubscription();
            if (sub) {
                await send('unsubscribe', sub.toJSON()).catch(() => {});
                await sub.unsubscribe();
            }
            status.textContent = 'Notifications désactivées sur ce téléphone.';
            refresh().catch(() => {});
        });
        refresh().catch(() => { status.textContent = 'Notifications indisponibles.'; });
    })();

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
            const res = await fetch(`/api/admin/slots?date=${encodeURIComponent(dateInput.value)}`, { headers: { Accept: 'application/json' } });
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
