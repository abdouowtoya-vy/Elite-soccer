<?php
/**
 * Règles métier des réservations : génération des créneaux à partir des
 * horaires d'ouverture, contrôle de disponibilité, création, modification
 * et annulation. Utilisé par l'API publique et par l'espace admin.
 */

declare(strict_types=1);

/** Levée quand un créneau est déjà pris (violation de l'index unique). */
final class SlotTakenException extends RuntimeException {}

/** Levée quand une donnée saisie est invalide ; le message est affichable. */
final class BookingValidationException extends InvalidArgumentException {}

final class Booking
{
    /** Durée d'un créneau en minutes (le terrain se loue à l'heure). */
    public const SLOT_MINUTES = 60;

    /* ------------------------------------------------------------------ */
    /* Horaires et créneaux                                                */
    /* ------------------------------------------------------------------ */

    /** Horaires des 7 jours, indexés par weekday (0 = dimanche). */
    public static function openingHours(): array
    {
        $rows = db()->query('SELECT weekday, is_open, open_time, close_time FROM opening_hours ORDER BY weekday')
            ->fetchAll();
        $hours = [];
        foreach ($rows as $row) {
            $hours[(int) $row['weekday']] = $row;
        }
        return $hours;
    }

    /**
     * Liste des créneaux théoriques d'une journée d'ouverture.
     * Chaque créneau : minutes depuis minuit de la date (peut dépasser 1440
     * si l'ouverture se prolonge après minuit).
     *
     * @return int[] minutes de début
     */
    public static function slotMinutesForDate(DateTimeImmutable $date): array
    {
        $weekday = (int) $date->format('w');
        $stmt = db()->prepare('SELECT is_open, open_time, close_time FROM opening_hours WHERE weekday = ?');
        $stmt->execute([$weekday]);
        $h = $stmt->fetch();

        if (!$h || !(int) $h['is_open']) {
            return [];
        }

        $open = self::toMinutes($h['open_time']);
        $close = self::toMinutes($h['close_time']);
        if ($close <= $open) {
            $close += 1440; // fermeture après minuit
        }

        $slots = [];
        for ($m = $open; $m + self::SLOT_MINUTES <= $close; $m += self::SLOT_MINUTES) {
            $slots[] = $m;
        }
        return $slots;
    }

    /**
     * Créneaux d'une date avec leur état : free | booked | past.
     *
     * @param bool $withDetails inclure l'identité du client (admin uniquement)
     */
    public static function slotsForDate(DateTimeImmutable $date, bool $withDetails = false): array
    {
        $ymd = $date->format('Y-m-d');

        // Réservations confirmées de la journée, indexées par heure.
        $stmt = db()->prepare(
            'SELECT r.id, r.start_time, c.name, c.phone
               FROM reservations r
               JOIN customers c ON c.id = r.customer_id
              WHERE r.reservation_date = ? AND r.status = "confirmed"'
        );
        $stmt->execute([$ymd]);
        $booked = [];
        foreach ($stmt->fetchAll() as $row) {
            $booked[hm($row['start_time'])] = $row;
        }

        $now = new DateTimeImmutable();
        $slots = [];
        foreach (self::slotMinutesForDate($date) as $m) {
            $time = self::fromMinutes($m);
            $start = $date->modify("+{$m} minutes");
            $end = $date->modify('+' . ($m + self::SLOT_MINUTES) . ' minutes');

            $status = 'free';
            if (isset($booked[$time])) {
                $status = 'booked';
            } elseif ($start <= $now) {
                $status = 'past';
            }

            $slot = [
                'time'   => $time,
                'end'    => $end->format('H:i'),
                'night'  => $m >= 1440, // après minuit
                'status' => $status,
            ];
            if ($withDetails && isset($booked[$time])) {
                $slot['reservation'] = [
                    'id'    => (int) $booked[$time]['id'],
                    'name'  => $booked[$time]['name'],
                    'phone' => $booked[$time]['phone'],
                ];
            }
            $slots[] = $slot;
        }

        // Réservations existantes hors horaires actuels (horaires modifiés
        // après coup) : on les affiche quand même côté admin.
        if ($withDetails) {
            $known = array_column($slots, 'time');
            foreach ($booked as $time => $row) {
                if (!in_array($time, $known, true)) {
                    $slots[] = [
                        'time' => $time, 'end' => '', 'night' => false, 'status' => 'booked',
                        'outside' => true,
                        'reservation' => ['id' => (int) $row['id'], 'name' => $row['name'], 'phone' => $row['phone']],
                    ];
                }
            }
        }

        return $slots;
    }

    /** Dates autorisées pour une réservation en ligne : aujourd'hui → J+N. */
    public static function isDateInPublicWindow(DateTimeImmutable $date): bool
    {
        $today = new DateTimeImmutable('today');
        $max = $today->modify('+' . (int) config('app.days_ahead', 30) . ' days');
        return $date >= $today && $date <= $max;
    }

    /**
     * Vérifie qu'un créneau existe dans les horaires du jour et n'est pas
     * passé. Lève BookingValidationException sinon.
     */
    public static function assertSlotOpen(DateTimeImmutable $date, string $time): void
    {
        foreach (self::slotMinutesForDate($date) as $m) {
            if (self::fromMinutes($m) === $time) {
                if ($date->modify("+{$m} minutes") <= new DateTimeImmutable()) {
                    throw new BookingValidationException(t('err.slot_past'));
                }
                return;
            }
        }
        throw new BookingValidationException(t('err.slot_unavailable'));
    }

    /** Le créneau fait-il partie des horaires du jour ? (admin : passé autorisé) */
    public static function slotExists(DateTimeImmutable $date, string $time): bool
    {
        foreach (self::slotMinutesForDate($date) as $m) {
            if (self::fromMinutes($m) === $time) {
                return true;
            }
        }
        return false;
    }

    /* ------------------------------------------------------------------ */
    /* Validation des saisies                                              */
    /* ------------------------------------------------------------------ */

    /**
     * Nettoie et valide les champs communs. Retourne [nom, téléphone, date, heure].
     */
    public static function validateInput(string $name, string $phone, string $date, string $time): array
    {
        $name = trim(preg_replace('/\s+/u', ' ', $name) ?? '');
        $length = mb_strlen($name);
        if ($length < 2 || $length > 80) {
            throw new BookingValidationException(t('err.name'));
        }

        $normalizedPhone = normalize_phone($phone);
        if ($normalizedPhone === null) {
            throw new BookingValidationException(t('err.phone'));
        }

        $dateObj = parse_date($date);
        if ($dateObj === null) {
            throw new BookingValidationException(t('err.date'));
        }

        if (!preg_match('/^([01]\d|2[0-3]):00$/', $time)) {
            throw new BookingValidationException(t('err.time'));
        }

        return [$name, $normalizedPhone, $dateObj, $time];
    }

    /* ------------------------------------------------------------------ */
    /* Écritures                                                           */
    /* ------------------------------------------------------------------ */

    /**
     * Crée une réservation confirmée.
     * La contrainte UNIQUE de la base garantit qu'un créneau ne peut être
     * réservé qu'une fois, même en cas de requêtes simultanées.
     *
     * @throws SlotTakenException
     * @return array{id:int, token:string} identifiant et clé secrète d'annulation
     *         (la clé est gardée dans le navigateur du client, seule son empreinte est stockée)
     */
    public static function create(
        string $name,
        string $phone,
        DateTimeImmutable $date,
        string $time,
        string $source,
        ?string $notes = null
    ): array {
        $token = bin2hex(random_bytes(32));
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $customerId = self::upsertCustomer($name, $phone);

            $stmt = $pdo->prepare(
                'INSERT INTO reservations (customer_id, reservation_date, start_time, source, notes, whatsapp_status, cancel_token_hash)
                 VALUES (?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $customerId,
                $date->format('Y-m-d'),
                $time . ':00',
                $source,
                $notes !== '' ? $notes : null,
                $source === 'online' ? 'pending' : 'none',
                hash('sha256', $token),
            ]);
            $id = (int) $pdo->lastInsertId();
            $pdo->commit();
            return ['id' => $id, 'token' => $token];
        } catch (PDOException $e) {
            $pdo->rollBack();
            if (self::isDuplicate($e)) {
                throw new SlotTakenException(t('err.slot_taken'), 0, $e);
            }
            throw $e;
        }
    }

    /**
     * Modifie une réservation existante (admin).
     *
     * @throws SlotTakenException
     */
    public static function update(
        int $id,
        string $name,
        string $phone,
        DateTimeImmutable $date,
        string $time,
        string $status,
        ?string $notes
    ): void {
        $pdo = db();
        $pdo->beginTransaction();
        try {
            $customerId = self::upsertCustomer($name, $phone);
            $stmt = $pdo->prepare(
                'UPDATE reservations
                    SET customer_id = ?, reservation_date = ?, start_time = ?, status = ?, notes = ?,
                        cancelled_by = IF(status = "cancelled", COALESCE(cancelled_by, "admin"), NULL)
                  WHERE id = ?'
            );
            $stmt->execute([
                $customerId,
                $date->format('Y-m-d'),
                $time . ':00',
                $status === 'cancelled' ? 'cancelled' : 'confirmed',
                $notes !== '' ? $notes : null,
                $id,
            ]);
            $pdo->commit();
        } catch (PDOException $e) {
            $pdo->rollBack();
            if (self::isDuplicate($e)) {
                throw new SlotTakenException(t('err.slot_occupied'), 0, $e);
            }
            throw $e;
        }
    }

    /** Annule une réservation ; $by = admin | client. */
    public static function cancel(int $id, string $by = 'admin'): void
    {
        db()->prepare('UPDATE reservations SET status = "cancelled", cancelled_by = ? WHERE id = ?')
            ->execute([$by === 'client' ? 'client' : 'admin', $id]);
    }

    /**
     * Réservation du client identifiée par son id et la clé secrète gardée
     * dans son navigateur ; null si la clé ne correspond pas.
     */
    public static function findForClient(int $id, string $token): ?array
    {
        if ($id <= 0 || !preg_match('/^[a-f0-9]{64}$/', $token)) {
            return null;
        }
        $stmt = db()->prepare(
            'SELECT r.*, c.name, c.phone
               FROM reservations r JOIN customers c ON c.id = r.customer_id
              WHERE r.id = ? AND r.cancel_token_hash = ?'
        );
        $stmt->execute([$id, hash('sha256', $token)]);
        return $stmt->fetch() ?: null;
    }

    /** Le client peut-il encore annuler lui-même ? (plus de N h avant le match) */
    public static function isCancellableByClient(array $r): bool
    {
        if ($r['status'] !== 'confirmed') {
            return false;
        }
        $start = self::slotStart(new DateTimeImmutable($r['reservation_date']), hm($r['start_time']));
        $hours = (int) config('app.cancel_hours_before', 2);
        return $start->modify("-{$hours} hours") > new DateTimeImmutable();
    }

    /**
     * Annulation en ligne par le client depuis l'appareil qui a réservé.
     *
     * @throws BookingValidationException message affichable au client
     * @return array la réservation annulée (avec nom et téléphone)
     */
    public static function cancelByClient(int $id, string $token): array
    {
        $r = self::findForClient($id, $token);
        if ($r === null) {
            throw new BookingValidationException(t('err.not_found'));
        }
        if ($r['status'] === 'cancelled') {
            throw new BookingValidationException(t('err.already_cancelled'));
        }
        if (!self::isCancellableByClient($r)) {
            throw new BookingValidationException(
                t('err.cancel_late', ['hours' => (int) config('app.cancel_hours_before', 2)])
            );
        }

        self::cancel((int) $r['id'], 'client');
        return $r;
    }

    /**
     * Date et heure réelles de début d'un créneau (un créneau de nuit,
     * ex. 01:00, tombe le lendemain de la journée d'ouverture).
     */
    public static function slotStart(DateTimeImmutable $date, string $time): DateTimeImmutable
    {
        foreach (self::slotMinutesForDate($date) as $m) {
            if (self::fromMinutes($m) === $time) {
                return $date->modify("+{$m} minutes");
            }
        }
        return $date->modify('+' . self::toMinutes($time) . ' minutes');
    }

    /** Réservation + client, ou null. */
    public static function find(int $id): ?array
    {
        $stmt = db()->prepare(
            'SELECT r.*, c.name, c.phone
               FROM reservations r JOIN customers c ON c.id = r.customer_id
              WHERE r.id = ?'
        );
        $stmt->execute([$id]);
        return $stmt->fetch() ?: null;
    }

    public static function setWhatsAppStatus(int $id, string $status): void
    {
        db()->prepare('UPDATE reservations SET whatsapp_status = ? WHERE id = ?')->execute([$status, $id]);
    }

    /* ------------------------------------------------------------------ */
    /* Outils internes                                                     */
    /* ------------------------------------------------------------------ */

    /** Crée le client ou met à jour son nom ; retourne son id. */
    private static function upsertCustomer(string $name, string $phone): int
    {
        $stmt = db()->prepare(
            'INSERT INTO customers (name, phone) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE name = VALUES(name), id = LAST_INSERT_ID(id)'
        );
        $stmt->execute([$name, $phone]);
        return (int) db()->lastInsertId();
    }

    private static function isDuplicate(PDOException $e): bool
    {
        return ($e->errorInfo[1] ?? null) === 1062; // ER_DUP_ENTRY
    }

    public static function toMinutes(string $time): int
    {
        [$h, $m] = array_map('intval', explode(':', $time));
        return $h * 60 + $m;
    }

    public static function fromMinutes(int $minutes): string
    {
        $minutes %= 1440;
        return sprintf('%02d:%02d', intdiv($minutes, 60), $minutes % 60);
    }
}
