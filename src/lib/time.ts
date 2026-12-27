/**
 * Dates et heures « murales » de Nouakchott.
 *
 * Toutes les règles métier comparent des instants exprimés en minutes
 * murales (date de la journée d'ouverture + minutes depuis minuit), comme
 * le faisait le PHP avec date_default_timezone_set('Africa/Nouakchott').
 */
import { site } from '@/config/site';

const DAY_MS = 86_400_000;

/** Date AAAA-MM-JJ valide, sinon null. */
export function parseDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? value : null;
}

/** Nombre de jours depuis 1970 (sans fuseau) d'une date AAAA-MM-JJ. */
export function dayNumber(ymd: string): number {
  const [y, m, d] = ymd.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function fromDayNumber(n: number): string {
  return new Date(n * DAY_MS).toISOString().slice(0, 10);
}

export function addDays(ymd: string, days: number): string {
  return fromDayNumber(dayNumber(ymd) + days);
}

/** 0 = dimanche … 6 = samedi. */
export function weekdayOf(ymd: string): number {
  return new Date(dayNumber(ymd) * DAY_MS).getUTCDay();
}

/** Instant mural (minutes depuis 1970) d'une date + minutes depuis minuit. */
export function wallMinutes(ymd: string, minutes: number): number {
  return dayNumber(ymd) * 1440 + minutes;
}

/** « Maintenant » à Nouakchott, en minutes murales et date du jour. */
export function nowInBusinessTz(now: Date = new Date()): { today: string; wall: number; wallMs: number } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: site.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const today = `${String(get('year')).padStart(4, '0')}-${String(get('month')).padStart(2, '0')}-${String(get('day')).padStart(2, '0')}`;
  const secOfDay = get('hour') * 3600 + get('minute') * 60 + get('second') + (now.getTime() % 1000) / 1000;
  const wallMs = (dayNumber(today) * 86400 + secOfDay) * 1000;
  return { today, wall: wallMs / 60000, wallMs };
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + (m || 0);
}

export function fromMinutes(minutes: number): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** « 18:00 » à partir de « 18:00:00 ». */
export function hm(time: string): string {
  return time.slice(0, 5);
}

const DAYS_FR = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MONTHS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

/** « samedi 26 décembre 2026 ». */
export function formatDateFr(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return `${DAYS_FR[weekdayOf(ymd)]} ${d} ${MONTHS_FR[m - 1]} ${y}`;
}

/** Date lisible dans la langue demandée. */
export function formatDateLocal(ymd: string, lang: 'fr' | 'ar'): string {
  if (lang === 'fr') return formatDateFr(ymd);
  const [y, m, d] = ymd.split('-').map(Number);
  return `${DAYS_AR[weekdayOf(ymd)]} ${d} ${MONTHS_AR[m - 1]} ${y}`;
}

/** « 26/12/2026 ». */
export function formatDmy(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

/** Horodatage (timestamptz) → « 26/12/2026 à 14:05 », heure de Nouakchott. */
export function formatDateTimeFr(iso: string): string {
  const parts = new Intl.DateTimeFormat('fr-FR', {
    timeZone: site.timezone, day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(iso));
  const g = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${g('day')}/${g('month')}/${g('year')} à ${g('hour')}:${g('minute')}`;
}

/** Horodatage (timestamptz) → date AAAA-MM-JJ à Nouakchott. */
export function isoToBusinessDate(iso: string): string {
  return nowInBusinessTz(new Date(iso)).today;
}

export const WEEKDAY_NAMES_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

/** 80000 → « 80 000 » (comme number_format(…, 0, ',', ' ')). */
export function formatPrice(n: number): string {
  return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}
