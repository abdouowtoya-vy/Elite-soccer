/** Tableau de réservations (tableau de bord et liste). */
import { formatPhone } from '@/lib/phone';
import { formatDmy } from '@/lib/time';
import type { AdminReservation } from '@/features/admin/queries';
import { CsrfField } from './AdminShell';

const WA_LABELS: Record<string, [string, string]> = {
  sent: ['✓', 'Notification WhatsApp envoyée'],
  failed: ['✗', 'Échec de la notification WhatsApp'],
  pending: ['…', 'Notification en cours'],
  disabled: ['–', 'Notifications WhatsApp désactivées'],
  none: ['', ''],
};
const SOURCES: Record<string, string> = { online: 'En ligne', admin: 'Admin', subscription: 'Abonnement' };

export function ReservationTable({ rows, returnTo, showDate, csrf }: { rows: AdminReservation[]; returnTo: string; showDate: boolean; csrf: string }) {
  return (
    <div className="table-wrap">
      <table className="table">
        <thead>
          <tr>
            {showDate && <th>Date</th>}
            <th>Heure</th>
            <th>Client</th>
            <th>Téléphone</th>
            <th>Origine</th>
            <th>Statut</th>
            <th className="actions-col">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const [waIcon, waTitle] = WA_LABELS[r.whatsapp_status] ?? ['', ''];
            return (
              <tr key={r.id} className={r.status === 'cancelled' ? 'is-cancelled' : ''}>
                {showDate && <td data-label="Date">{formatDmy(r.reservation_date)}</td>}
                <td data-label="Heure"><strong>{r.start_time}</strong></td>
                <td data-label="Client">
                  <span className="cell-stack">
                    <span className="client-name">{r.name}</span>
                    {r.notes ? <small className="muted">{r.notes}</small> : null}
                  </span>
                </td>
                <td data-label="Téléphone">
                  <a href={`https://wa.me/${r.phone}`} target="_blank" rel="noopener">{formatPhone(r.phone)}</a>
                </td>
                <td data-label="Origine">
                  {SOURCES[r.source] ?? r.source}
                  {waIcon !== '' && <> <span className={`wa wa-${r.whatsapp_status}`} title={waTitle}>WA {waIcon}</span></>}
                </td>
                <td data-label="Statut">
                  <span className={`status status-${r.status}`}>
                    {r.status === 'confirmed' ? 'Confirmée' : r.cancelled_by === 'client' ? 'Annulée par le client' : 'Annulée'}
                  </span>
                </td>
                <td className="actions">
                  <a className="btn btn-light btn-sm" href={`/admin/reservations/edit?id=${r.id}`}>Modifier</a>
                  {r.status === 'confirmed' && (
                    <form method="post" action="/api/admin/reservations/cancel" data-confirm="Annuler cette réservation ?">
                      <CsrfField token={csrf} />
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="return" value={returnTo} />
                      <button type="submit" className="btn btn-danger btn-sm">Annuler</button>
                    </form>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
