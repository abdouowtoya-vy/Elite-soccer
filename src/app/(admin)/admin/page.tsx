/** Tableau de bord : chiffres du jour et planning d'une date. */
import { AdminTitle } from '@/components/admin/AdminShell';
import { Flashes } from '@/components/admin/Flashes';
import { ReservationTable } from '@/components/admin/ReservationTable';
import { PushCard } from '@/components/admin/PushCard';
import { takeFlashes } from '@/features/admin/flash';
import { dayReservations, stats } from '@/features/admin/queries';
import { getOpeningHours, slotsForDate } from '@/features/booking/repo';
import { pageContext } from '@/lib/request';
import { env } from '@/lib/env';
import { addDays, formatDateFr, nowInBusinessTz, parseDate } from '@/lib/time';

export const dynamic = 'force-dynamic';

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { csrf } = await pageContext();
  const today = nowInBusinessTz().today;
  const ymd = parseDate(sp.date) ?? today;
  const isToday = ymd === today;

  const hours = await getOpeningHours();
  const [slots, todaySlots, s, rows, flashes] = await Promise.all([
    slotsForDate(ymd, true, hours),
    isToday ? Promise.resolve(null) : slotsForDate(today, false, hours),
    stats(),
    dayReservations(ymd),
    takeFlashes(),
  ]);
  const counts = { free: 0, booked: 0, past: 0 };
  for (const x of slots) counts[x.status]++;
  const todayFree = (todaySlots ?? slots).filter((x) => x.status === 'free').length;

  return (
    <>
      <AdminTitle>Tableau de bord</AdminTitle>
      <Flashes items={flashes} />
      <h1>Tableau de bord</h1>

      <section className="stats">
        <div className="stat"><span>{s.today_count}</span>Réservations aujourd’hui</div>
        <div className="stat"><span>{todayFree}</span>Créneaux encore libres aujourd’hui</div>
        <div className="stat"><span>{s.week_count}</span>Réservations sur 7 jours</div>
        <div className="stat"><span>{s.new_online}</span>Nouvelles réservations en ligne (24 h)</div>
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Planning du {formatDateFr(ymd)}{isToday && <> <em className="badge">Aujourd’hui</em></>}</h2>
          <form method="get" className="inline-form">
            <a className="btn btn-light" href={`?date=${addDays(ymd, -1)}`} aria-label="Jour précédent">‹</a>
            <input type="date" name="date" defaultValue={ymd} data-autosubmit="" />
            <a className="btn btn-light" href={`?date=${addDays(ymd, 1)}`} aria-label="Jour suivant">›</a>
            {!isToday && <a className="btn btn-light" href="/admin">Aujourd’hui</a>}
          </form>
        </div>

        <p className="muted">
          {counts.booked} occupé(s) · {counts.free} libre(s) · {counts.past} passé(s) libre(s)
        </p>

        {slots.length === 0 ? (
          <p className="empty">Le complexe est fermé ce jour-là (voir <a href="/admin/hours">Horaires</a>).</p>
        ) : (
          <div className="slot-grid">
            {slots.map((x) => x.status === 'booked' ? (
              <a key={x.time} className="slot slot-booked" href={`/admin/reservations/edit?id=${x.reservation!.id}`}>
                <strong>{x.time}{x.night ? ' 🌙' : ''}</strong>
                <span>{x.reservation!.name}</span>
                {x.outside && <small>hors horaires</small>}
              </a>
            ) : (
              <a key={x.time} className={`slot slot-${x.status}`} href={`/admin/reservations/edit?date=${ymd}&time=${x.time}`}>
                <strong>{x.time}{x.night ? ' 🌙' : ''}</strong>
                <span>{x.status === 'free' ? 'Libre — ajouter' : 'Passé'}</span>
              </a>
            ))}
          </div>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Réservations de la journée</h2>
          <a className="btn btn-primary" href={`/admin/reservations/edit?date=${ymd}`}>+ Ajouter</a>
        </div>
        {rows.length === 0 ? (
          <p className="empty">Aucune réservation pour cette date.</p>
        ) : (
          <ReservationTable rows={rows} returnTo={`/admin?date=${ymd}`} showDate={false} csrf={csrf} />
        )}
      </section>

      <PushCard vapidPublicKey={env.vapidPublicKey()} csrf={csrf} />
    </>
  );
}
