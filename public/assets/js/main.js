/**
 * ELITE SOCCER — Interactions publiques
 *  - menu mobile
 *  - apparition des sections au défilement
 *  - système de réservation (chargement des créneaux, sélection, envoi)
 */
(() => {
    'use strict';

    document.documentElement.classList.add('js');

    /* ---------------- Traductions ----------------
       Les textes (français ou arabe) sont fournis par la page dans
       <script type="application/json" id="i18n">. {nom} est remplacé. */
    const I18N = (() => {
        try { return JSON.parse(document.getElementById('i18n').textContent); } catch { return {}; }
    })();
    const tr = (key, vars = {}) => (I18N[key] || key).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    const RTL = document.documentElement.dir === 'rtl';

    /* ---------------- Menu mobile ---------------- */
    const toggle = document.querySelector('.nav-toggle');
    const nav = document.getElementById('main-nav');
    if (toggle && nav) {
        const setOpen = (open) => {
            nav.classList.toggle('open', open);
            toggle.setAttribute('aria-expanded', String(open));
        };
        toggle.addEventListener('click', () => setOpen(!nav.classList.contains('open')));
        nav.addEventListener('click', (e) => { if (e.target.closest('a')) setOpen(false); });
    }

    /* ---------------- Apparition au défilement ---------------- */
    const revealEls = document.querySelectorAll('.reveal');
    if ('IntersectionObserver' in window) {
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('is-visible');
                    io.unobserve(entry.target);
                }
            });
        }, { threshold: 0.12 });
        revealEls.forEach((el) => io.observe(el));
    } else {
        revealEls.forEach((el) => el.classList.add('is-visible'));
    }

    /* ---------------- Carrousel des installations ----------------
       Une installation à la fois : glisser (mobile), flèches, points,
       ou flèches du clavier. */
    const track = document.getElementById('carousel-track');
    if (track) {
        const slides = Array.from(track.children);
        const prevBtn = document.getElementById('carousel-prev');
        const nextBtn = document.getElementById('carousel-next');
        const dots = Array.from(document.querySelectorAll('.carousel-dot'));
        const smooth = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
        let current = 0;
        const dirSign = RTL ? -1 : 1; // en arabe, le défilement va vers la gauche

        const update = (index) => {
            current = index;
            prevBtn.disabled = index === 0;
            nextBtn.disabled = index === slides.length - 1;
            dots.forEach((d, i) => d.setAttribute('aria-selected', String(i === index)));
            slides.forEach((s, i) => s.setAttribute('aria-hidden', String(i !== index)));
        };
        const goTo = (index) => {
            const i = Math.max(0, Math.min(slides.length - 1, index));
            track.scrollTo({ left: dirSign * i * track.clientWidth, behavior: smooth });
            update(i);
        };

        prevBtn.addEventListener('click', () => goTo(current - 1));
        nextBtn.addEventListener('click', () => goTo(current + 1));
        dots.forEach((d) => d.addEventListener('click', () => goTo(Number(d.dataset.index))));
        track.addEventListener('keydown', (e) => {
            const forward = RTL ? 'ArrowLeft' : 'ArrowRight';
            const back = RTL ? 'ArrowRight' : 'ArrowLeft';
            if (e.key === forward) { e.preventDefault(); goTo(current + 1); }
            if (e.key === back) { e.preventDefault(); goTo(current - 1); }
        });

        // Après un glissement au doigt, on met à jour les points et les flèches.
        let ticking = false;
        track.addEventListener('scroll', () => {
            if (ticking) return;
            ticking = true;
            requestAnimationFrame(() => {
                update(Math.round(Math.abs(track.scrollLeft) / track.clientWidth));
                ticking = false;
            });
        }, { passive: true });

        // Garde la bonne installation visible si la fenêtre change de taille.
        window.addEventListener('resize', () => track.scrollTo({ left: dirSign * current * track.clientWidth }));
        update(0);

        /* Défilement automatique toutes les 5 s, en boucle.
           Pause : survol de la souris, doigt posé, clavier, onglet caché ou
           carrousel hors de l'écran. Désactivé si l'utilisateur a demandé
           moins d'animations dans son système. */
        const AUTOPLAY_MS = 5000;
        const carousel = document.getElementById('facilities-carousel');
        const progress = document.getElementById('carousel-progress');
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        carousel.style.setProperty('--autoplay-ms', `${AUTOPLAY_MS}ms`);
        let timer = null;
        let inView = false;
        let hovering = false;
        let touchedUntil = 0;
        let keyboardFocus = false;

        const restartProgress = () => {
            progress.classList.remove('run');
            void progress.offsetWidth; // relance l'animation CSS
            progress.classList.add('run');
        };
        const stop = () => { clearTimeout(timer); timer = null; };
        const canPlay = () => !reduceMotion && inView && !document.hidden && !hovering && !keyboardFocus && Date.now() >= touchedUntil;
        const schedule = () => {
            stop();
            carousel.classList.toggle('is-paused', !canPlay());
            if (!canPlay()) return;
            restartProgress();
            timer = setTimeout(() => {
                goTo((current + 1) % slides.length); // après la dernière, retour à la première
                schedule();
            }, AUTOPLAY_MS);
        };

        // Toute action de l'utilisateur relance le compte à rebours.
        [prevBtn, nextBtn, ...dots].forEach((b) => b.addEventListener('click', schedule));
        carousel.addEventListener('mouseenter', () => { hovering = true; schedule(); });
        carousel.addEventListener('mouseleave', () => { hovering = false; schedule(); });
        carousel.addEventListener('touchstart', () => { touchedUntil = Date.now() + 8000; schedule(); setTimeout(schedule, 8100); }, { passive: true });
        // Pause pendant la navigation au clavier uniquement (un tap sur une flèche ne bloque pas).
        carousel.addEventListener('focusin', (e) => { keyboardFocus = e.target.matches(':focus-visible'); schedule(); });
        carousel.addEventListener('focusout', () => { keyboardFocus = false; schedule(); });
        document.addEventListener('visibilitychange', schedule);
        if ('IntersectionObserver' in window) {
            new IntersectionObserver(([entry]) => { inView = entry.isIntersecting; schedule(); }, { threshold: 0.4 }).observe(carousel);
        } else {
            inView = true;
            schedule();
        }
    }

    /* ---------------- Réservation ---------------- */
    const booking = document.getElementById('booking');
    if (!booking) return;

    const csrf = document.querySelector('meta[name="csrf-token"]').content;
    const dateInput = document.getElementById('booking-date');
    const dateLabel = document.getElementById('date-label');
    const slotsBox = document.getElementById('slots');
    const form = document.getElementById('booking-form');
    const selectedBox = document.getElementById('selected-slot');
    const message = document.getElementById('form-message');
    const submitBtn = document.getElementById('submit-btn');
    const confirmation = document.getElementById('confirmation');
    const confirmationText = document.getElementById('confirmation-text');
    const section = document.getElementById('reservation');
    const nameInput = document.getElementById('name');
    const phoneInput = document.getElementById('phone');

    const REFRESH_MS = 30000; // actualisation automatique
    let selectedTime = null;
    let currentLabel = '';
    let refreshTimer = null;
    let sectionVisible = false;
    let loadController = null;

    /** Numéro mauritanien : 8 chiffres commençant par 2, 3 ou 4, avec ou sans +222 / 00222. */
    const isMauritanianPhone = (value) => {
        let d = value.replace(/\D/g, '');
        if (d.length === 13 && d.startsWith('00222')) d = d.slice(5);
        else if (d.length === 11 && d.startsWith('222')) d = d.slice(3);
        return /^[234]\d{7}$/.test(d);
    };

    /** Affiche un message d'erreur sous le formulaire. */
    const showError = (text) => { message.textContent = text || ''; };

    const updateSelection = () => {
        if (selectedTime) {
            selectedBox.textContent = tr('selected', { date: currentLabel, time: selectedTime });
            selectedBox.classList.add('is-set');
        } else {
            selectedBox.textContent = tr('none');
            selectedBox.classList.remove('is-set');
        }
        submitBtn.disabled = !selectedTime;
    };

    /** Construit la grille des créneaux. */
    const renderSlots = (slots) => {
        slotsBox.replaceChildren();

        if (!slots.length) {
            const p = document.createElement('p');
            p.className = 'slots-empty';
            p.textContent = tr('closed');
            slotsBox.append(p);
            return;
        }

        let stillAvailable = false;
        slots.forEach((slot) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'slot';
            btn.setAttribute('role', 'radio');
            btn.dataset.time = slot.time;
            btn.textContent = slot.time;

            const small = document.createElement('small');
            if (slot.status === 'booked') {
                btn.classList.add('is-booked');
                btn.disabled = true;
                small.textContent = tr('booked');
            } else if (slot.status === 'past') {
                btn.classList.add('is-past');
                btn.disabled = true;
                small.textContent = tr('past');
            } else {
                small.textContent = tr('until', { end: slot.end }) + (slot.night ? ` ${tr('night')}` : '');
            }
            btn.append(small);

            const isSelected = slot.status === 'free' && slot.time === selectedTime;
            if (isSelected) stillAvailable = true;
            btn.setAttribute('aria-checked', String(isSelected));
            slotsBox.append(btn);
        });

        // Le créneau choisi a été pris entre-temps : on le désélectionne.
        if (selectedTime && !stillAvailable) {
            selectedTime = null;
            showError(tr('slot_gone'));
        }
        updateSelection();
    };

    /** Charge les créneaux de la date choisie. */
    const loadSlots = async ({ silent = false } = {}) => {
        const date = dateInput.value;
        if (!date) return;

        if (loadController) loadController.abort();
        loadController = new AbortController();

        if (!silent) {
            slotsBox.setAttribute('aria-busy', 'true');
            slotsBox.replaceChildren(Object.assign(document.createElement('p'), { className: 'slots-empty', textContent: tr('loading') }));
        }

        try {
            const res = await fetch(`api/slots.php?date=${encodeURIComponent(date)}`, {
                headers: { Accept: 'application/json' },
                signal: loadController.signal,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || tr('load_error'));

            currentLabel = data.dateLabel;
            dateLabel.textContent = data.dateLabel;
            renderSlots(data.slots);
        } catch (err) {
            if (err.name === 'AbortError') return;
            if (!silent) {
                slotsBox.innerHTML = '';
                const p = document.createElement('p');
                p.className = 'slots-empty';
                p.textContent = err.name === 'TypeError' ? tr('load_error') : (err.message || tr('load_error'));
                slotsBox.append(p);
            }
        } finally {
            slotsBox.setAttribute('aria-busy', 'false');
        }
    };

    /* Sélection d'un créneau */
    slotsBox.addEventListener('click', (e) => {
        const btn = e.target.closest('.slot');
        if (!btn || btn.disabled) return;
        selectedTime = btn.dataset.time;
        slotsBox.querySelectorAll('.slot').forEach((b) => b.setAttribute('aria-checked', String(b === btn)));
        showError('');
        updateSelection();
        document.getElementById('name').focus({ preventScroll: window.innerWidth >= 960 });
    });

    /* Changement de date */
    dateInput.addEventListener('change', () => {
        selectedTime = null;
        showError('');
        updateSelection();
        loadSlots();
    });

    /* Envoi de la réservation */
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        showError('');

        const name = nameInput.value.trim();
        const phone = phoneInput.value.trim();

        if (!selectedTime) return showError(tr('choose_first'));
        if (name.length < 2) { nameInput.focus(); return showError(tr('name_required')); }
        if (!isMauritanianPhone(phone)) {
            phoneInput.focus();
            return showError(tr('phone_invalid'));
        }

        submitBtn.disabled = true;
        submitBtn.textContent = tr('sending');

        try {
            const res = await fetch('api/book.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({
                    csrf,
                    date: dateInput.value,
                    time: selectedTime,
                    name,
                    phone,
                    website: document.getElementById('website').value,
                }),
            });
            const data = await res.json().catch(() => ({}));

            if (!res.ok) {
                showError(data.error || tr('book_failed'));
                if (res.status === 409) {
                    selectedTime = null;
                    loadSlots({ silent: true }); // le créneau apparaît désormais « Réservé »
                }
                return;
            }

            // Succès : affichage de la confirmation.
            const r = data.reservation;
            confirmationText.textContent = tr('thanks', { name: r.name, date: r.dateLabel, time: r.time });
            // Clé d'annulation gardée dans ce navigateur (jamais affichée).
            rememberBooking(r.id, r.cancelToken);
            document.getElementById('confirmation-cancel-help').textContent =
                tr('cancel_later', { hours: r.cancelHours });
            refreshMyBookings();
            booking.hidden = true;
            confirmation.hidden = false;
            confirmation.focus();
            form.reset();
            selectedTime = null;
            loadSlots({ silent: true });
        } catch {
            showError(tr('network'));
        } finally {
            submitBtn.textContent = tr('submit');
            updateSelection();
        }
    });

    /* Nouvelle réservation */
    document.getElementById('new-booking').addEventListener('click', () => {
        confirmation.hidden = true;
        booking.hidden = false;
        updateSelection();
        loadSlots();
        section.scrollIntoView({ behavior: 'smooth' });
    });

    /* Actualisation automatique : toutes les 30 s quand la section est visible,
       et dès que l'utilisateur revient sur l'onglet. */
    const scheduleRefresh = () => {
        clearInterval(refreshTimer);
        if (sectionVisible && !document.hidden) {
            refreshTimer = setInterval(() => loadSlots({ silent: true }), REFRESH_MS);
        }
    };
    if ('IntersectionObserver' in window) {
        new IntersectionObserver(([entry]) => {
            sectionVisible = entry.isIntersecting;
            scheduleRefresh();
        }).observe(section);
    }
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden && sectionVisible) loadSlots({ silent: true });
        scheduleRefresh();
    });

    /* ---------------- Vos réservations / annulation ----------------
       Au moment de la réservation, le serveur remet une clé secrète que l'on
       garde dans ce navigateur. Seul l'appareil qui a réservé voit donc
       l'encadré « Vos réservations » et peut annuler. */
    const STORAGE_KEY = 'eliteSoccerBookings';
    const myBox = document.getElementById('my-bookings');
    const myList = document.getElementById('my-bookings-list');
    const myHelp = document.getElementById('my-bookings-help');
    const myMsg = document.getElementById('my-bookings-message');

    const readStored = () => {
        try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch { return []; }
    };
    const writeStored = (items) => {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(-20))); } catch { /* navigation privée */ }
    };
    function rememberBooking(id, token) {
        if (id && token) writeStored([...readStored().filter((b) => b.id !== id), { id, token }]);
    }
    const setMyMessage = (text, ok = false) => {
        myMsg.textContent = text;
        myMsg.classList.toggle('is-success', ok);
    };

    const renderMyBookings = (list, cancelHours) => {
        myList.replaceChildren();
        list.forEach((r) => {
            const li = document.createElement('li');
            const info = document.createElement('div');
            const title = document.createElement('strong');
            title.textContent = tr('selected', { date: r.dateLabel, time: r.time });
            const who = document.createElement('span');
            who.textContent = tr('on_behalf', { name: r.name });
            info.append(title, who);
            li.append(info);

            if (r.cancellable) {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'btn btn-danger btn-sm';
                btn.textContent = tr('cancel');
                btn.dataset.id = r.id;
                li.append(btn);
            } else {
                const note = document.createElement('span');
                note.className = 'note';
                note.textContent = tr('too_late', { hours: cancelHours });
                li.append(note);
            }
            myList.append(li);
        });
        myHelp.textContent = tr('my_help', { hours: cancelHours });
        myBox.hidden = list.length === 0 && !myMsg.textContent;
    };

    /** Interroge le serveur pour les réservations connues de ce navigateur. */
    async function refreshMyBookings() {
        const stored = readStored();
        if (!stored.length) {
            myBox.hidden = !myMsg.textContent;
            myList.replaceChildren();
            return;
        }
        try {
            const res = await fetch('api/my_reservations.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ csrf, items: stored }),
            });
            if (!res.ok) return;
            const data = await res.json();
            // On oublie les réservations annulées ou passées.
            const keep = new Set(data.reservations.map((r) => r.id));
            writeStored(stored.filter((b) => keep.has(b.id)));
            renderMyBookings(data.reservations, data.cancelHours);
        } catch { /* hors ligne : on réessaiera plus tard */ }
    }

    myList.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-id]');
        if (!btn) return;
        const id = Number(btn.dataset.id);
        const item = readStored().find((b) => b.id === id);
        if (!item) return;
        if (!window.confirm(tr('confirm_cancel'))) return;

        btn.disabled = true;
        setMyMessage('');
        try {
            const res = await fetch('api/cancel.php', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
                body: JSON.stringify({ csrf, id, token: item.token }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                btn.disabled = false;
                return setMyMessage(data.error || tr('cancel_failed'));
            }
            const r = data.reservation;
            writeStored(readStored().filter((b) => b.id !== id));
            setMyMessage(tr('cancelled', { date: r.dateLabel, time: r.time }), true);
            refreshMyBookings();
            if (r.date === dateInput.value) loadSlots({ silent: true });
        } catch {
            btn.disabled = false;
            setMyMessage(tr('network'));
        }
    });

    refreshMyBookings();
    loadSlots();
})();
