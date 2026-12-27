/** Clients : coordonnées, nombre de réservations, dernière venue. */
import { AdminTitle } from '@/components/admin/AdminShell';
import { countClients, listClients } from '@/features/admin/queries';
import { formatPhone } from '@/lib/phone';
import { formatDmy, isoToBusinessDate } from '@/lib/time';

export const dynamic = 'force-dynamic';
const CLIENTS_PER_PAGE = 30;

export default async function Clients({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const total = await countClients(q);
  const pages = Math.max(1, Math.ceil(total / CLIENTS_PER_PAGE));
  const page = Math.min(Math.max(1, Math.trunc(Number(sp.page) || 1)), pages);
  const { rows } = await listClients(q, CLIENTS_PER_PAGE, (page - 1) * CLIENTS_PER_PAGE);
  const fmt = (d: string | null) => (d ? formatDmy(d) : '—');
  const pageLink = (p: number) => `?${new URLSearchParams({ q, page: String(p) }).toString()}`;

  return (
    <>
      <AdminTitle>Clients</AdminTitle>
      <div className="page-head">
        <h1>Clients</h1>
        <a className="btn btn-light" href="/api/admin/export?type=clients">Exporter (CSV)</a>
      </div>

      <form method="get" className="card filters">
        <label className="grow">Recherche <input type="search" name="q" defaultValue={q} placeholder="Nom ou téléphone" /></label>
        <button className="btn btn-primary" type="submit">Rechercher</button>
        {q !== '' && <a className="btn btn-light" href="/admin/clients">Réinitialiser</a>}
      </form>

      <section className="card">
        <p className="muted">{total} client(s)</p>
        {rows.length === 0 ? (
          <p className="empty">Aucun client trouvé.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead><tr><th>Nom</th><th>Téléphone / WhatsApp</th><th>Réservations</th><th>Annulées</th><th>Dernière venue</th><th>Prochaine</th><th>Client depuis</th><th></th></tr></thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Nom"><strong>{c.name}</strong></td>
                    <td data-label="Téléphone">
                      <a href={`tel:+${c.phone}`}>{formatPhone(c.phone)}</a>
                      {' · '}<a href={`https://wa.me/${c.phone}`} target="_blank" rel="noopener">WhatsApp</a>
                    </td>
                    <td data-label="Réservations">{c.confirmed_count}</td>
                    <td data-label="Annulées">{c.cancelled_count}</td>
                    <td data-label="Dernière venue">{fmt(c.last_visit)}</td>
                    <td data-label="Prochaine">{fmt(c.next_visit)}</td>
                    <td data-label="Client depuis">{fmt(isoToBusinessDate(c.created_at))}</td>
                    <td className="actions"><a className="btn btn-light btn-sm" href={`/admin/reservations?q=${encodeURIComponent(c.phone)}`}>Historique</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <nav className="pagination" aria-label="Pagination">
            {page > 1 && <a className="btn btn-light btn-sm" href={pageLink(page - 1)}>‹ Précédent</a>}
            <span>Page {page} / {pages}</span>
            {page < pages && <a className="btn btn-light btn-sm" href={pageLink(page + 1)}>Suivant ›</a>}
          </nav>
        )}
      </section>
    </>
  );
}
