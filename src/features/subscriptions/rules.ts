/**
 * Abonnements mensuels (fonctions pures). Port de legacy-php/src/Subscription.php.
 *
 * 1. Le client choisit ses heures par semaine, une date de début et ses
 *    créneaux hebdomadaires libres les 4 semaines.
 * 2. La demande est « en attente » ; le responsable est prévenu.
 * 3. Le responsable valide (après paiement) : toutes les réservations des
 *    4 semaines sont créées en une seule transaction.
 */
import { site } from '@/config/site';
import { addDays, fromMinutes, formatDateFr, nowInBusinessTz, weekdayOf } from '@/lib/time';
import { t, type Lang } from '@/i18n';
import {
  BookingValidationError, slotCount, slotMinutesForDate, slotStartWall, slotsForDate, TIME_RE,
  type BookedRow, type HoursByWeekday,
} from '@/features/booking/rules';

/** Durée d'un abonnement, en semaines. */
export const WEEKS = 4;
/** Ordre d'affichage : lundi → dimanche. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

export interface WeeklySlot { weekday: number; time: string }

export function minHours(): number {
  return Math.max(1, Math.trunc(site.subscription.hoursPerWeek));
}

/** Prix mensuel d'une heure hebdomadaire (prix de base / heures de base). */
export function pricePerHour(): number {
  return Math.round(site.subscription.price / minHours());
}

export function priceFor(hours: number): number {
  return hours * pricePerHour();
}

/** Maximum : valeur configurée, sinon total des heures d'ouverture de la semaine. */
export function maxHours(hours: HoursByWeekday): number {
  let max = Math.trunc(site.subscription.maxHoursPerWeek ?? 0);
  if (max <= 0) {
    max = 0;
    for (const h of hours.values()) max += slotCount(h);
  }
  return Math.max(minHours(), max);
}

/** Dates (journées d'ouverture) d'un créneau hebdomadaire sur l'abonnement. */
export function occurrences(start: string, weekday: number): string[] {
  const offset = (weekday - weekdayOf(start) + 7) % 7;
  const first = addDays(start, offset);
  return Array.from({ length: WEEKS }, (_, k) => addDays(first, 7 * k));
}

/** Toutes les dates couvertes par un abonnement commençant à start. */
export function coveredDates(start: string): string[] {
  return Array.from({ length: WEEKS * 7 }, (_, k) => addDays(start, k));
}

export function weekdayLabel(lang: Lang, weekday: number): string {
  return t(lang, `day.${weekday}`);
}

export interface WeeklyGrid {
  start: string;
  end: string;
  days: { weekday: number; label: string }[];
  times: { time: string; night: boolean }[];
  cells: Record<string, 'free' | 'taken'>;
}

/**
 * Grille hebdomadaire : « free » si le créneau est libre les 4 semaines,
 * sinon « taken ». bookedByDate : réservations confirmées par date.
 */
export function weeklyGrid(
  start: string, hours: HoursByWeekday, bookedByDate: Map<string, BookedRow[]>, lang: Lang, now: Date = new Date(),
): WeeklyGrid {
  const cache = new Map<string, Map<string, string>>();
  const statusesFor = (d: string) => {
    let m = cache.get(d);
    if (!m) {
      m = new Map(slotsForDate(d, hours, bookedByDate.get(d) ?? [], false, now).map((s) => [s.time, s.status]));
      cache.set(d, m);
    }
    return m;
  };

  const times = new Map<string, number>();
  const cells: Record<string, 'free' | 'taken'> = {};
  for (const weekday of WEEK_ORDER) {
    const dates = occurrences(start, weekday);
    for (const m of slotMinutesForDate(dates[0], hours)) {
      const time = fromMinutes(m);
      times.set(time, Math.min(times.get(time) ?? Number.MAX_SAFE_INTEGER, m));
      const free = dates.every((d) => statusesFor(d).get(time) === 'free');
      cells[`${weekday}-${time}`] = free ? 'free' : 'taken';
    }
  }
  const sortedTimes = [...times.entries()].sort((a, b) => a[1] - b[1]);

  return {
    start,
    end: addDays(start, WEEKS * 7 - 1),
    days: WEEK_ORDER.map((weekday) => ({ weekday, label: weekdayLabel(lang, weekday) })),
    times: sortedTimes.map(([time, m]) => ({ time, night: m >= 1440 })),
    cells,
  };
}

/** Créneaux d'une demande : uniques, au bon format, exactement `hours`. */
export function cleanSlots(slots: unknown, hours: number): WeeklySlot[] {
  const list = Array.isArray(slots) ? slots : [];
  const clean = new Map<string, WeeklySlot>();
  for (const slot of list) {
    const s = (slot ?? {}) as Record<string, unknown>;
    const weekday = Number.isInteger(Number(s.weekday)) && s.weekday !== null && s.weekday !== '' ? Number(s.weekday) : -1;
    const time = typeof s.time === 'string' ? s.time : String(s.time ?? '');
    if (weekday < 0 || weekday > 6 || !TIME_RE.test(time)) throw new BookingValidationError('err.sub_slots');
    clean.set(`${weekday}-${time}`, { weekday, time });
  }
  if (clean.size !== hours || list.length !== hours) throw new BookingValidationError('err.sub_count', { hours });
  return [...clean.values()];
}

/** Lundi d'abord, dimanche en dernier ; puis par heure. */
export function sortSlots<T extends WeeklySlot>(slots: T[]): T[] {
  return [...slots].sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.time.localeCompare(b.time));
}

/** « Lundi 20:00, Jeudi 20:00 ». */
export function slotsLabel(lang: Lang, slots: WeeklySlot[]): string {
  return slots.map((s) => `${weekdayLabel(lang, s.weekday)} ${s.time}`).join(', ');
}

/**
 * Validation par l'admin : réservations à créer et conflits éventuels.
 * Un créneau déjà passé (validation tardive) est ignoré ; sinon il doit
 * exister dans les horaires du jour et être libre.
 */
export function planValidation(
  start: string, slots: WeeklySlot[], hours: HoursByWeekday, bookedByDate: Map<string, BookedRow[]>, now: Date = new Date(),
): { rows: { date: string; time: string }[]; conflicts: string[] } {
  const nowWall = nowInBusinessTz(now).wall;
  const rows: { date: string; time: string }[] = [];
  const conflicts: string[] = [];
  for (const slot of slots) {
    for (const date of occurrences(start, slot.weekday)) {
      if (slotStartWall(date, slot.time, hours) <= nowWall) continue;
      const s = slotsForDate(date, hours, bookedByDate.get(date) ?? [], false, now).find((x) => x.time === slot.time);
      const status = s ? s.status : 'closed';
      if (status !== 'free') {
        conflicts.push(`${formatDateFr(date)} ${slot.time}${status === 'closed' ? ' (fermé)' : ' (déjà réservé)'}`);
      } else {
        rows.push({ date, time: slot.time });
      }
    }
  }
  return { rows, conflicts };
}

export function isStartInWindow(start: string, now: Date = new Date()): boolean {
  const today = nowInBusinessTz(now).today;
  return start >= today && start <= addDays(today, site.daysAhead);
}
