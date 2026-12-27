<?php
/**
 * Abonnements mensuels.
 *
 * 1. Le client choisit son nombre d'heures par semaine, une date de début
 *    et ses créneaux hebdomadaires (ex. lundi 20:00 + jeudi 20:00) parmi
 *    ceux qui sont libres les 4 semaines.
 * 2. La demande est enregistrée « en attente » et le responsable est prévenu.
 * 3. Le responsable valide dans l'admin (après paiement) : le site crée en
 *    une seule fois toutes les réservations des 4 semaines.
 *
 * Les créneaux sont rattachés à la journée d'ouverture, comme les
 * réservations : un créneau de 01:00 après une ouverture à 16:00 le
 * vendredi est enregistré « vendredi 01:00 ».
 */

declare(strict_types=1);

final class Subscription
{
    /** Durée d'un abonnement, en semaines. */
    public const WEEKS = 4;

    /* ------------------------------------------------------------------ */
    /* Tarif et limites                                                    */
    /* ------------------------------------------------------------------ */

    /** Heures par semaine minimum (formule de base). */
    public static function minHours(): int
    {
        return max(1, (int) config('subscription.hours_per_week', 2));
    }

    /** Prix mensuel d'une heure hebdomadaire (prix de base / heures de base). */
    public static function pricePerHour(): int
    {
        return (int) round((int) config('subscription.price', 0) / self::minHours());
    }

    public static function priceFor(int $hours): int
    {
        return $hours * self::pricePerHour();
    }

    /**
     * Heures par semaine maximum : la valeur configurée, sinon le total des
     * heures d'ouverture de la semaine.
     */
    public static function maxHours(): int
    {
        $max = (int) config('subscription.max_hours_per_week', 0);
        if ($max <= 0) {
            foreach (Booking::openingHours() as $h) {
                if ((int) $h['is_open']) {
                    $o = Booking::toMinutes($h['open_time']);
                    $c = Booking::toMinutes($h['close_time']);
                    $max += intdiv(($c <= $o ? $c + 1440 : $c) - $o, Booking::SLOT_MINUTES);
                }
            }
        }
        return max(self::minHours(), $max);
    }

    /* ------------------------------------------------------------------ */
    /* Disponibilités                                                      */
    /* ------------------------------------------------------------------ */

    /** Dates autorisées pour le début : aujourd'hui → J+N. */
    public static function isStartInWindow(DateTimeImmutable $start): bool
    {
        return Booking::isDateInPublicWindow($start);
    }

    /**
     * Les dates (journées d'ouverture) d'un créneau hebdomadaire sur la
     * durée de l'abonnement, à partir de $start.
     *
     * @return DateTimeImmutable[]
     */
    public static function occurrences(DateTimeImmutable $start, int $weekday): array
    {
        $offset = ($weekday - (int) $start->format('w') + 7) % 7;
        $first = $start->modify("+{$offset} days");
        $dates = [];
        for ($k = 0; $k < self::WEEKS; $k++) {
            $dates[] = $first->modify('+' . (7 * $k) . ' days');
        }
        return $dates;
    }

    /**
     * Grille hebdomadaire pour le client : pour chaque jour et chaque heure,
     * « free » si le créneau est libre les 4 semaines, sinon « taken ».
     * Un créneau absent des horaires d'un jour n'apparaît pas.
     *
     * @return array{start:string, end:string, days:array, times:array, cells:array}
     */
    public static function weeklyGrid(DateTimeImmutable $start): array
    {
        $cache = [];
        $slotsFor = static function (DateTimeImmutable $d) use (&$cache): array {
            $key = $d->format('Y-m-d');
            if (!isset($cache[$key])) {
                $cache[$key] = [];
                foreach (Booking::slotsForDate($d) as $s) {
                    $cache[$key][$s['time']] = $s['status'];
                }
            }
            return $cache[$key];
        };

        $times = [];   // heure → position dans la journée (minutes, > 1440 la nuit)
        $cells = [];
        $order = [1, 2, 3, 4, 5, 6, 0]; // lundi → dimanche
        foreach ($order as $weekday) {
            $dates = self::occurrences($start, $weekday);
            foreach (Booking::slotMinutesForDate($dates[0]) as $m) {
                $time = Booking::fromMinutes($m);
                $times[$time] = min($times[$time] ?? PHP_INT_MAX, $m);
                $free = true;
                foreach ($dates as $d) {
                    if (($slotsFor($d)[$time] ?? null) !== 'free') {
                        $free = false;
                        break;
                    }
                }
                $cells["{$weekday}-{$time}"] = $free ? 'free' : 'taken';
            }
        }
        asort($times);

        $days = [];
        foreach ($order as $weekday) {
            $days[] = ['weekday' => $weekday, 'label' => self::weekdayLabel($weekday)];
        }

        return [
            'start' => $start->format('Y-m-d'),
            'end'   => $start->modify('+' . (self::WEEKS * 7 - 1) . ' days')->format('Y-m-d'),
            'days'  => $days,
            'times' => array_map(
                static fn(string $t, int $m) => ['time' => $t, 'night' => $m >= 1440],
                array_keys($times),
                array_values($times)
            ),
            'cells' => $cells,
        ];
    }

    /** Nom du jour dans la langue courante. */
    public static function weekdayLabel(int $weekday): string
    {
        return t('day.' . $weekday);
    }

    /* ------------------------------------------------------------------ */
    /* Demande (site public)                                               */
    /* ------------------------------------------------------------------ */

    /**
     * Enregistre une demande d'abonnement « en attente ».
     *
     * @param array<int, array{weekday:int, time:string}> $slots
     * @throws BookingValidationException message affichable au client
     * @return array la demande (id, prix, créneaux…)
     */
    public static function request(string $rawName, string $rawPhone, string $rawStart, int $hours, array $slots): array
    {
        $name = trim(preg_replace('/\s+/u', ' ', $rawName) ?? '');
        if (mb_strlen($name) < 2 || mb_strlen($name) > 80) {
            throw new BookingValidationException(t('err.name'));
        }
        $phone = normalize_phone($rawPhone);
        if ($phone === null) {
            throw new BookingValidationException(t('err.phone'));
        }
        $start = parse_date($rawStart);
        if ($start === null || !self::isStartInWindow($start)) {
            throw new BookingValidationException(t('err.sub_start'));
        }
        if ($hours < self::minHours() || $hours > self::maxHours()) {
            throw new BookingValidationException(t('err.sub_hours'));
        }

        // Créneaux : uniques, au bon format, exactement $hours, tous libres.
        $clean = [];
        foreach ($slots as $slot) {
            $weekday = (int) ($slot['weekday'] ?? -1);
            $time = (string) ($slot['time'] ?? '');
            if ($weekday < 0 || $weekday > 6 || !preg_match('/^([01]\d|2[0-3]):00$/', $time)) {
                throw new BookingValidationException(t('err.sub_slots'));
            }
            $clean["{$weekday}-{$time}"] = ['weekday' => $weekday, 'time' => $time];
        }
        if (count($clean) !== $hours || count($slots) !== $hours) {
            throw new BookingValidationException(t('err.sub_count', ['hours' => $hours]));
        }
        $grid = self::weeklyGrid($start)['cells'];
        foreach ($clean as $key => $_) {
            if (($grid[$key] ?? null) !== 'free') {
                throw new BookingValidationException(t('err.sub_taken'));
            }
        }

        $price = self::priceFor($hours);
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $customerId = Booking::upsertCustomer($name, $phone);
            $pdo->prepare(
                'INSERT INTO subscriptions (customer_id, hours_per_week, price, start_date, weeks, whatsapp_status)
                 VALUES (?, ?, ?, ?, ?, "pending")'
            )->execute([$customerId, $hours, $price, $start->format('Y-m-d'), self::WEEKS]);
            $id = (int) $pdo->lastInsertId();

            $stmt = $pdo->prepare('INSERT INTO subscription_slots (subscription_id, weekday, start_time) VALUES (?, ?, ?)');
            foreach ($clean as $slot) {
                $stmt->execute([$id, $slot['weekday'], $slot['time'] . ':00']);
            }
            $pdo->commit();
        } catch (Throwable $e) {
            $pdo->rollBack();
            throw $e;
        }

        return self::find($id);
    }

    /* ------------------------------------------------------------------ */
    /* Lecture                                                             */
    /* ------------------------------------------------------------------ */

    /** Demande + client + créneaux (triés lundi → dimanche), ou null. */
    public static function find(int $id): ?array
    {
        $stmt = db()->prepare(
            'SELECT s.*, c.name, c.phone FROM subscriptions s JOIN customers c ON c.id = s.customer_id WHERE s.id = ?'
        );
        $stmt->execute([$id]);
        $sub = $stmt->fetch();
        if (!$sub) {
            return null;
        }
        $sub['slots'] = self::slotsOf($id);
        return $sub;
    }

    /** @return array<int, array{weekday:int, time:string}> */
    public static function slotsOf(int $id): array
    {
        $stmt = db()->prepare('SELECT weekday, start_time FROM subscription_slots WHERE subscription_id = ?');
        $stmt->execute([$id]);
        $slots = array_map(
            static fn(array $r) => ['weekday' => (int) $r['weekday'], 'time' => hm($r['start_time'])],
            $stmt->fetchAll()
        );
        // Lundi d'abord, dimanche en dernier ; puis par heure.
        usort($slots, static fn($a, $b) => [($a['weekday'] + 6) % 7, $a['time']] <=> [($b['weekday'] + 6) % 7, $b['time']]);
        return $slots;
    }

    /** « Lundi 20:00, Jeudi 20:00 » dans la langue courante. */
    public static function slotsLabel(array $slots): string
    {
        return implode(', ', array_map(
            static fn(array $s) => self::weekdayLabel($s['weekday']) . ' ' . $s['time'],
            $slots
        ));
    }

    /* ------------------------------------------------------------------ */
    /* Décisions du responsable (admin)                                    */
    /* ------------------------------------------------------------------ */

    /**
     * Valide une demande : crée toutes les réservations des 4 semaines dans
     * une seule transaction. Si un seul créneau est déjà pris, rien n'est
     * créé et la liste des conflits est renvoyée.
     *
     * @return string[] conflits (« lundi 4 janvier 2027 20:00 »), vide si validé
     */
    public static function validate(int $id): array
    {
        $sub = self::find($id);
        if ($sub === null || $sub['status'] !== 'pending') {
            throw new BookingValidationException('Cette demande ne peut plus être validée.');
        }
        $start = new DateTimeImmutable($sub['start_date']);

        // Vérification préalable, pour lister tous les conflits d'un coup.
        $conflicts = [];
        $now = new DateTimeImmutable();
        foreach ($sub['slots'] as $slot) {
            foreach (self::occurrences($start, $slot['weekday']) as $date) {
                // Un créneau déjà passé (validation tardive) est simplement ignoré.
                if (Booking::slotStart($date, $slot['time']) <= $now) {
                    continue;
                }
                // Sinon il doit exister dans les horaires du jour et être libre.
                $status = 'closed';
                foreach (Booking::slotsForDate($date) as $s) {
                    if ($s['time'] === $slot['time']) {
                        $status = $s['status'];
                    }
                }
                if ($status !== 'free') {
                    $conflicts[] = format_date_fr($date->format('Y-m-d')) . ' ' . $slot['time']
                        . ($status === 'closed' ? ' (fermé)' : ' (déjà réservé)');
                }
            }
        }
        if ($conflicts) {
            return $conflicts;
        }

        $pdo = db();
        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'INSERT INTO reservations (customer_id, subscription_id, reservation_date, start_time, source, notes)
                 VALUES (?, ?, ?, ?, "subscription", ?)'
            );
            foreach ($sub['slots'] as $slot) {
                foreach (self::occurrences($start, $slot['weekday']) as $date) {
                    // Un créneau déjà passé (validation tardive) n'est pas recréé.
                    if (Booking::slotStart($date, $slot['time']) <= $now) {
                        continue;
                    }
                    $stmt->execute([
                        $sub['customer_id'], $id, $date->format('Y-m-d'), $slot['time'] . ':00',
                        'Abonnement n°' . $id,
                    ]);
                }
            }
            $pdo->prepare('UPDATE subscriptions SET status = "active", validated_at = NOW() WHERE id = ?')->execute([$id]);
            $pdo->commit();
        } catch (PDOException $e) {
            $pdo->rollBack();
            if (Booking::isDuplicate($e)) {
                return ['Un créneau vient d’être réservé par quelqu’un d’autre. Réessayez pour voir lequel.'];
            }
            throw $e;
        }
        return [];
    }

    public static function reject(int $id): void
    {
        db()->prepare('UPDATE subscriptions SET status = "rejected" WHERE id = ? AND status = "pending"')->execute([$id]);
    }

    /** Arrête un abonnement actif : ses réservations à venir sont annulées. */
    public static function cancel(int $id): int
    {
        $pdo = db();
        $pdo->beginTransaction();
        $pdo->prepare('UPDATE subscriptions SET status = "cancelled" WHERE id = ? AND status = "active"')->execute([$id]);
        $stmt = $pdo->prepare(
            'UPDATE reservations SET status = "cancelled", cancelled_by = "admin"
              WHERE subscription_id = ? AND status = "confirmed" AND reservation_date >= CURDATE()'
        );
        $stmt->execute([$id]);
        $pdo->commit();
        return $stmt->rowCount();
    }

    public static function setWhatsAppStatus(int $id, string $status): void
    {
        db()->prepare('UPDATE subscriptions SET whatsapp_status = ? WHERE id = ?')->execute([$status, $id]);
    }

    public static function pendingCount(): int
    {
        return (int) db()->query('SELECT COUNT(*) FROM subscriptions WHERE status = "pending"')->fetchColumn();
    }
}
