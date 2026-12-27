/**
 * Règles métier des réservations (fonctions pures, sans base de données).
 * Port fidèle de legacy-php/src/Booking.php.
 */
import { site } from '@/config/site';
import { normalizePhone } from '@/lib/phone';
import { fromMinutes, hm, nowInBusinessTz, parseDate, toMinutes, wallMinutes, weekdayOf, addDays, dayNumber } from '@/lib/time';

/** Durée d'un créneau en minutes (le terrain se loue à l'heure). */
export const SLOT_MINUTES = 60;

export interface OpeningHour {
  weekday: number;
  is_open: boolean;
  open_time: string;
  close_time: string;
}

export type HoursByWeekday = Map<number, OpeningHour>;

export interface BookedRow {
  id: number;
  start_time: string;
  name: string;
  phone: string;
}

export interface Slot {
  time: string;
  end: string;
  night: boolean;
  status: 'free' | 'booked' | 'past';
  outside?: boolean;
  reservation?: { id: number; name: string; phone: string };
}

/** Erreur dont le message est affichable (clé de traduction + variables). */
export class BookingValidationError extends Error {
  constructor(public readonly key: string, public readonly vars: Record<string, string | number> = {}, public readonly raw?: string) {
    super(raw ?? key);
  }
}

/** Créneau déjà pris (violation de l'index unique). */
export class SlotTakenError extends Error {}

export function indexHours(rows: OpeningHour[]): HoursByWeekday {
  return new Map(rows.map((r) => [r.weekday, r]));
}

/** Nombre de créneaux d'une journée d'ouverture (0 si fermée). */
export function slotCount(h: OpeningHour | undefined): number {
  if (!h || !h.is_open) return 0;
  const open = toMinutes(h.open_time);
  let close = toMinutes(h.close_time);
  if (close <= open) close += 1440;
  return Math.floor((close - open) / SLOT_MINUTES);
}

/**
 * Minutes de début des créneaux d'une journée (> 1440 après minuit).
 */
export function slotMinutesForDate(ymd: string, hours: HoursByWeekday): number[] {
  const h = hours.get(weekdayOf(ymd));
  if (!h || !h.is_open) return [];
  const open = toMinutes(h.open_time);
  let close = toMinutes(h.close_time);
  if (close <= open) close += 1440; // fermeture après minuit
  const slots: number[] = [];
  for (let m = open; m + SLOT_MINUTES <= close; m += SLOT_MINUTES) slots.push(m);
  return slots;
}

/** Créneaux d'une date avec leur état : free | booked | past. */
export function slotsForDate(
  ymd: string,
  hours: HoursByWeekday,
  bookedRows: BookedRow[],
  withDetails = false,
  now: Date = new Date(),
): Slot[] {
  const booked = new Map(bookedRows.map((r) => [hm(r.start_time), r]));
  const nowWall = nowInBusinessTz(now).wall;
  const slots: Slot[] = [];

  for (const m of slotMinutesForDate(ymd, hours)) {
    const time = fromMinutes(m);
    const row = booked.get(time);
    let status: Slot['status'] = 'free';
    if (row) status = 'booked';
    else if (wallMinutes(ymd, m) <= nowWall) status = 'past';

    const slot: Slot = { time, end: fromMinutes(m + SLOT_MINUTES), night: m >= 1440, status };
    if (withDetails && row) slot.reservation = { id: Number(row.id), name: row.name, phone: row.phone };
    slots.push(slot);
  }

  // Réservations hors horaires actuels (horaires modifiés après coup) : admin.
  if (withDetails) {
    const known = new Set(slots.map((s) => s.time));
    for (const [time, row] of booked) {
      if (!known.has(time)) {
        slots.push({
          time, end: '', night: false, status: 'booked', outside: true,
          reservation: { id: Number(row.id), name: row.name, phone: row.phone },
        });
      }
    }
  }
  return slots;
}

/** Dates autorisées pour une réservation en ligne : aujourd'hui → J+N. */
export function isDateInPublicWindow(ymd: string, now: Date = new Date()): boolean {
  const today = nowInBusinessTz(now).today;
  const d = dayNumber(ymd);
  return d >= dayNumber(today) && d <= dayNumber(addDays(today, site.daysAhead));
}

/** Le créneau existe dans les horaires du jour et n'est pas passé. */
export function assertSlotOpen(ymd: string, time: string, hours: HoursByWeekday, now: Date = new Date()): void {
  for (const m of slotMinutesForDate(ymd, hours)) {
    if (fromMinutes(m) === time) {
      if (wallMinutes(ymd, m) <= nowInBusinessTz(now).wall) throw new BookingValidationError('err.slot_past');
      return;
    }
  }
  throw new BookingValidationError('err.slot_unavailable');
}

/** Le créneau fait-il partie des horaires du jour ? (admin : passé autorisé) */
export function slotExists(ymd: string, time: string, hours: HoursByWeekday): boolean {
  return slotMinutesForDate(ymd, hours).some((m) => fromMinutes(m) === time);
}

/**
 * Instant mural de début d'un créneau (un créneau de nuit, ex. 01:00,
 * tombe le lendemain de la journée d'ouverture).
 */
export function slotStartWall(ymd: string, time: string, hours: HoursByWeekday): number {
  for (const m of slotMinutesForDate(ymd, hours)) {
    if (fromMinutes(m) === time) return wallMinutes(ymd, m);
  }
  return wallMinutes(ymd, toMinutes(time));
}

/** Le client peut-il encore annuler lui-même ? (plus de N h avant le match) */
export function isCancellableByClient(
  r: { status: string; reservation_date: string; start_time: string },
  hours: HoursByWeekday,
  now: Date = new Date(),
): boolean {
  if (r.status !== 'confirmed') return false;
  const start = slotStartWall(r.reservation_date, hm(r.start_time), hours);
  return start - site.cancelHoursBefore * 60 > nowInBusinessTz(now).wall;
}

export const TIME_RE = /^([01]\d|2[0-3]):00$/;

/** Nettoie un nom : espaces normalisés, 2 à 80 caractères. */
export function cleanName(raw: string): string {
  const name = raw.replace(/\s+/gu, ' ').trim();
  const length = [...name].length;
  if (length < 2 || length > 80) throw new BookingValidationError('err.name');
  return name;
}

/** Valide les champs communs. Retourne [nom, téléphone, date, heure]. */
export function validateInput(name: string, phone: string, date: string, time: string): [string, string, string, string] {
  const cleanedName = cleanName(name);
  const normalizedPhone = normalizePhone(phone);
  if (normalizedPhone === null) throw new BookingValidationError('err.phone');
  const ymd = parseDate(date);
  if (ymd === null) throw new BookingValidationError('err.date');
  if (!TIME_RE.test(time)) throw new BookingValidationError('err.time');
  return [cleanedName, normalizedPhone, ymd, time];
}
