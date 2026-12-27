/** Liste de toutes les réservations, avec filtres et pagination. */
import { AdminTitle } from '@/components/admin/AdminShell';
import { Flashes } from '@/components/admin/Flashes';
import { ReservationTable } from '@/components/admin/ReservationTable';
import { takeFlashes } from '@/features/admin/flash';
import { countReservations, listReservations } from '@/features/admin/queries';
import { pageContext } from '@/lib/request';
import { parseDate } from '@/lib/time';

export const dynamic = 'force-dynamic';
const PER_PAGE = 25;

export default async function Reservations({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { csrf } = await pageContext();
  const from = parseDate(sp.from);
  const to = parseDate(sp.to);
  const status = sp.status === 'confirmed' || sp.status === 'cancelled' ? sp.status : '';
  const q = (sp.q ?? '').trim();
  const filters = { from, to, status, q };

  const total = await countReservations(filters);
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const page = Math.min(Math.max(1, Math.trunc(Number(sp.page) || 1)), pages);
  const [{ rows }, flashes] = await Promise.all([listReservations(filters, PER_PAGE, (page - 1) * PER_PAGE), takeFlashes()]);

  /** Conserve les filtres dans les liens de pagination. */
  const query = (extra: Record<string, string | number | null>) => {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries({ from, to, status, q, ...extra })) if (v !== null && v !== '') params.set(k, String(v));
    return params.toString();
  };
  const qs = query({ page: page > 1 ? page : null });
  const returnTo = '/admin/reservations' + (qs ? `?${qs}` : '');

  return (
    <>
      <AdminTitle>Réservations</AdminTitle>
      <Flashes items={flashes} />
      <div className="page-head">
        <h1>Réservations</h1>
        <div className="actions">
          <a className="btn btn-light" href="/api/admin/export?type=reservations">Exporter (CSV)</a>
          <a className="btn btn-primary" href="/admin/reservations/edit">+ Nouvelle réservation</a>
        </div>
      </div>

      <form method="get" className="card filters">
        <label>Du <input type="date" name="from" defaultValue={from ?? ''} /></label>
        <label>Au <input type="date" name="to" defaultValue={to ?? ''} /></label>
        <label>Statut
          <select name="status" defaultValue={status}>
            <option value="">Tous</option>
            <option value="confirmed">Confirmées</option>
            <option value="cancelled">Annulées</option>
          </select>
        </label>
        <label className="grow">Recherche <input type="search" name="q" defaultValue={q} placeholder="Nom ou téléphone" /></label>
        <button className="btn btn-primary" type="submit">Filtrer</button>
        <a className="btn btn-light" href="/admin/reservations">Réinitialiser</a>
      </form>

      <section className="card">
        <p className="muted">{total} réservation(s)</p>
        {rows.length === 0 ? (
          <p className="empty">Aucune réservation ne correspond à ces critères.</p>
        ) : (
          <ReservationTable rows={rows} returnTo={returnTo} showDate csrf={csrf} />
        )}
        {pages > 1 && (
          <nav className="pagination" aria-label="Pagination">
            {page > 1 && <a className="btn btn-light btn-sm" href={`?${query({ page: page - 1 })}`}>‹ Précédent</a>}
            <span>Page {page} / {pages}</span>
            {page < pages && <a className="btn btn-light btn-sm" href={`?${query({ page: page + 1 })}`}>Suivant ›</a>}
          </nav>
        )}
      </section>
    </>
  );
}
