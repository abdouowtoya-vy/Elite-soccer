import { describe, expect, it } from 'vitest';
import {
  assertSlotOpen, BookingValidationError, indexHours, isCancellableByClient, isDateInPublicWindow,
  slotMinutesForDate, slotsForDate, slotStartWall, validateInput, type OpeningHour,
} from '@/features/booking/rules';
import { cleanSlots, maxHours, minHours, occurrences, planValidation, pricePerHour, priceFor, weeklyGrid } from '@/features/subscriptions/rules';
import { normalizePhone, formatPhone } from '@/lib/phone';
import { addDays, formatDateFr, formatPrice, nowInBusinessTz, parseDate, wallMinutes, weekdayOf } from '@/lib/time';

const DEFAULT: OpeningHour[] = Array.from({ length: 7 }, (_, d) => ({ weekday: d, is_open: true, open_time: '18:00:00', close_time: '03:00:00' }));
const hours = indexHours(DEFAULT);
/** Nouakchott = UTC+0 toute l'année. */
const at = (iso: string) => new Date(iso + 'Z');

describe('téléphones mauritaniens', () => {
  it.each([
    ['22334455', '22222334455'], ['22 33 44 55', '22222334455'], ['+222 32 43 94 69', '22232439469'],
    ['00222 42334455', '22242334455'], ['222 33445566', '22233445566'],
  ])('accepte %s', (raw, expected) => expect(normalizePhone(raw)).toBe(expected));
  it.each(['12345678', '5233445', '+33 6 12 34 56 78', '2233445566', '', 'abc'])('refuse %s', (raw) => expect(normalizePhone(raw)).toBeNull());
  it('formate', () => expect(formatPhone('22222334455')).toBe('+222 22 33 44 55'));
});

describe('dates', () => {
  it('valide AAAA-MM-JJ', () => {
    expect(parseDate('2027-02-28')).toBe('2027-02-28');
    expect(parseDate('2027-02-30')).toBeNull();
    expect(parseDate('27-02-2027')).toBeNull();
    expect(parseDate(42)).toBeNull();
  });
  it('jour de semaine et libellés', () => {
    expect(weekdayOf('2026-12-27')).toBe(0);
    expect(formatDateFr('2026-12-26')).toBe('samedi 26 décembre 2026');
    expect(formatPrice(80000)).toBe('80 000');
    expect(nowInBusinessTz(at('2026-12-27T01:30:00')).today).toBe('2026-12-27');
  });
});

describe('créneaux 18h → 3h (après minuit)', () => {
  it('9 créneaux, la nuit rattachée à la veille', () => {
    const m = slotMinutesForDate('2027-01-04', hours);
    expect(m).toHaveLength(9);
    const slots = slotsForDate('2027-01-04', hours, [], false, at('2027-01-01T12:00:00'));
    expect(slots.map((s) => s.time)).toEqual(['18:00', '19:00', '20:00', '21:00', '22:00', '23:00', '00:00', '01:00', '02:00']);
    expect(slots.filter((s) => s.night).map((s) => s.time)).toEqual(['00:00', '01:00', '02:00']);
    expect(slots[8].end).toBe('03:00');
  });
  it('un créneau de 01:00 commence le lendemain', () => {
    expect(slotStartWall('2027-01-04', '01:00', hours)).toBe(wallMinutes('2027-01-05', 60));
  });
  it('passé / réservé', () => {
    const slots = slotsForDate('2027-01-04', hours, [{ id: 7, start_time: '20:00:00', name: 'A', phone: '22222334455' }], true, at('2027-01-05T00:30:00'));
    const by = Object.fromEntries(slots.map((s) => [s.time, s.status]));
    expect(by['20:00']).toBe('booked');
    expect(by['23:00']).toBe('past');
    expect(by['00:00']).toBe('past');
    expect(by['01:00']).toBe('free');
    expect(slots.find((s) => s.time === '20:00')?.reservation?.id).toBe(7);
  });
  it('jour fermé', () => {
    const closed = indexHours(DEFAULT.map((h) => (h.weekday === 1 ? { ...h, is_open: false } : h)));
    expect(slotsForDate('2027-01-04', closed, [])).toEqual([]);
  });
  it('réservation hors horaires visible côté admin', () => {
    const slots = slotsForDate('2027-01-04', hours, [{ id: 1, start_time: '10:00:00', name: 'X', phone: '22222334455' }], true);
    expect(slots.find((s) => s.time === '10:00')?.outside).toBe(true);
  });
  it('assertSlotOpen refuse passé et hors horaires', () => {
    expect(() => assertSlotOpen('2027-01-04', '10:00', hours, at('2027-01-01T00:00:00'))).toThrow(BookingValidationError);
    expect(() => assertSlotOpen('2027-01-04', '18:00', hours, at('2027-01-04T18:00:00'))).toThrowError('err.slot_past');
    expect(() => assertSlotOpen('2027-01-04', '02:00', hours, at('2027-01-05T01:59:00'))).not.toThrow();
  });
});

describe('fenêtre de 30 jours', () => {
  const now = at('2027-01-01T10:00:00');
  it('aujourd’hui → J+30', () => {
    expect(isDateInPublicWindow('2027-01-01', now)).toBe(true);
    expect(isDateInPublicWindow('2027-01-31', now)).toBe(true);
    expect(isDateInPublicWindow('2027-02-01', now)).toBe(false);
    expect(isDateInPublicWindow('2026-12-31', now)).toBe(false);
  });
});

describe('annulation par le client (2 h avant)', () => {
  const r = { status: 'confirmed', reservation_date: '2027-01-04', start_time: '20:00' };
  it('possible plus de 2 h avant', () => expect(isCancellableByClient(r, hours, at('2027-01-04T17:59:00'))).toBe(true));
  it('impossible à 2 h ou moins', () => expect(isCancellableByClient(r, hours, at('2027-01-04T18:00:00'))).toBe(false));
  it('créneau de nuit : compté depuis le lendemain', () => {
    expect(isCancellableByClient({ ...r, start_time: '01:00' }, hours, at('2027-01-04T22:30:00'))).toBe(true);
    expect(isCancellableByClient({ ...r, start_time: '01:00' }, hours, at('2027-01-04T23:30:00'))).toBe(false);
  });
  it('déjà annulée', () => expect(isCancellableByClient({ ...r, status: 'cancelled' }, hours, at('2027-01-01T00:00:00'))).toBe(false));
});

describe('validation des saisies', () => {
  it('nom, téléphone, date, heure', () => {
    expect(validateInput('  Ahmed   Ould  ', '22 33 44 55', '2027-01-04', '20:00')).toEqual(['Ahmed Ould', '22222334455', '2027-01-04', '20:00']);
    expect(() => validateInput('A', '22334455', '2027-01-04', '20:00')).toThrowError('err.name');
    expect(() => validateInput('Ahmed', '0612345678', '2027-01-04', '20:00')).toThrowError('err.phone');
    expect(() => validateInput('Ahmed', '22334455', '2027-13-01', '20:00')).toThrowError('err.date');
    expect(() => validateInput('Ahmed', '22334455', '2027-01-04', '20:30')).toThrowError('err.time');
    expect(validateInput('محمد أحمد', '33445566', '2027-01-04', '01:00')[0]).toBe('محمد أحمد');
  });
});

describe('abonnement', () => {
  it('prix : 80 000 MRU pour 2 h/semaine = 40 000 par heure', () => {
    expect(minHours()).toBe(2);
    expect(pricePerHour()).toBe(40000);
    expect(priceFor(2)).toBe(80000);
    expect(priceFor(7)).toBe(280000);
  });
  it('maximum = heures d’ouverture de la semaine (pas de plafond à 6 h)', () => expect(maxHours(hours)).toBe(63));
  it('4 occurrences à partir de la date de début', () => {
    expect(occurrences('2027-01-01', 1)).toEqual(['2027-01-04', '2027-01-11', '2027-01-18', '2027-01-25']);
    expect(occurrences('2027-01-04', 1)[0]).toBe('2027-01-04');
  });
  it('grille : pris si une seule des 4 semaines est occupée', () => {
    const booked = new Map([['2027-01-18', [{ id: 1, start_time: '20:00:00', name: 'X', phone: '22222334455' }]]]);
    const g = weeklyGrid('2027-01-01', hours, booked, 'fr', at('2026-12-31T00:00:00'));
    expect(g.cells['1-20:00']).toBe('taken');
    expect(g.cells['1-21:00']).toBe('free');
    expect(g.times.map((x) => x.time)[0]).toBe('18:00');
    expect(g.times.at(-1)).toEqual({ time: '02:00', night: true });
    expect(g.end).toBe('2027-01-28');
  });
  it('créneaux : exactement N, uniques', () => {
    expect(cleanSlots([{ weekday: 1, time: '20:00' }, { weekday: 4, time: '20:00' }], 2)).toHaveLength(2);
    expect(() => cleanSlots([{ weekday: 1, time: '20:00' }, { weekday: 1, time: '20:00' }], 2)).toThrowError('err.sub_count');
    expect(() => cleanSlots([{ weekday: 9, time: '20:00' }], 1)).toThrowError('err.sub_slots');
    expect(() => cleanSlots('x', 2)).toThrowError('err.sub_count');
  });
  it('validation : conflits listés, créneaux passés ignorés', () => {
    const booked = new Map([['2027-01-11', [{ id: 1, start_time: '20:00:00', name: 'X', phone: '22222334455' }]]]);
    const plan = planValidation('2027-01-01', [{ weekday: 1, time: '20:00' }], hours, booked, at('2027-01-04T21:00:00'));
    expect(plan.conflicts).toEqual(['lundi 11 janvier 2027 20:00 (déjà réservé)']);
    expect(plan.rows).toEqual([{ date: '2027-01-18', time: '20:00' }, { date: '2027-01-25', time: '20:00' }]);
    const ok = planValidation('2027-01-01', [{ weekday: 2, time: '01:00' }], hours, new Map(), at('2026-12-31T00:00:00'));
    expect(ok.rows).toHaveLength(4);
    expect(addDays(ok.rows[0].date, 0)).toBe('2027-01-05');
  });
});
