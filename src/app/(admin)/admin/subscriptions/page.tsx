/**
 * Abonnements : demandes en attente (à valider après paiement), actifs,
 * refusés et arrêtés. Valider = créer d'un coup les réservations des 4
 * semaines. Arrêter = annuler les réservations à venir.
 */
import { AdminTitle, CsrfField } from '@/components/admin/AdminShell';
import { Flashes } from '@/components/admin/Flashes';
import { takeFlashes } from '@/features/admin/flash';
import { listSubscriptions, subscriptionCounts } from '@/features/subscriptions/repo';
import { pageContext } from '@/lib/request';
import { formatPhone } from '@/lib/phone';
import { addDays, formatDateTimeFr, formatDmy, formatPrice, WEEKDAY_NAMES_FR } from '@/lib/time';

export const dynamic = 'force-dynamic';

const STATUSES: Record<string, string> = { pending: 'En attente', active: 'Actifs', rejected: 'Refusés', cancelled: 'Arrêtés' };
const BADGE: Record<string, [string, string]> = {
  pending: ['status-pending', 'En attente'],
  active: ['status-confirmed', 'Actif'],
  rejected: ['status-cancelled', 'Refusé'],
  cancelled: ['status-cancelled', 'Arrêté'],
};

function ActionForm({ csrf, id, action, status, confirm, className, label }: { csrf: string; id: number; action: string; status: string; confirm: string; className: string; label: string }) {
  return (
    <form method="post" action="/api/admin/subscriptions/action" data-confirm={confirm}>
      <CsrfField token={csrf} />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="action" value={action} />
      <input type="hidden" name="status_filter" value={status} />
      <button type="submit" className={className}>{label}</button>
    </form>
  );
}

export default async function Subscriptions({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { csrf } = await pageContext();
  const status = sp.status && sp.status in STATUSES ? sp.status : '';
  const [rows, counts, flashes] = await Promise.all([listSubscriptions(status), subscriptionCounts(), takeFlashes()]);

  return (
    <>
      <AdminTitle>Abonnements</AdminTitle>
      <Flashes items={flashes} />
      <h1>Abonnements</h1>

      <nav className="tabs" aria-label="Filtrer par statut">
        <a href="/admin/subscriptions" className={status === '' ? 'active' : ''}>Tous</a>
        {Object.entries(STATUSES).map(([key, label]) => (
          <a key={key} href={`?status=${key}`} className={status === key ? 'active' : ''}>{label} <span className="count">{counts[key]}</span></a>
        ))}
      </nav>

      {counts.pending > 0 && status !== 'pending' && (
        <div className="flash flash-info">{counts.pending} demande(s) en attente de validation.</div>
      )}

      {rows.length === 0 && <section className="card"><p className="empty">Aucun abonnement pour le moment.</p></section>}

      {rows.map((s) => {
        const end = addDays(s.start_date, s.weeks * 7 - 1);
        const [badgeClass, badgeLabel] = BADGE[s.status];
        return (
          <section key={s.id} className={`card sub-card ${s.status === 'pending' ? 'is-pending' : ''}`}>
            <div className="card-head">
              <h2>N°{s.id} — {s.name} <span className={`status ${badgeClass}`}>{badgeLabel}</span></h2>
              <span className="muted small">Demandé le {formatDateTimeFr(s.created_at)}</span>
            </div>

            <dl className="sub-details">
              <div><dt>Téléphone</dt><dd><a href={`https://wa.me/${s.phone}`} target="_blank" rel="noopener">{formatPhone(s.phone)}</a></dd></div>
              <div><dt>Formule</dt><dd>{s.hours_per_week} h / semaine — <strong>{formatPrice(s.price)} MRU</strong> / mois</dd></div>
              <div><dt>Période</dt><dd>{formatDmy(s.start_date)} → {formatDmy(end)} ({s.weeks} semaines)</dd></div>
              <div><dt>Créneaux</dt><dd>
                {s.slots.map((slot) => <span key={`${slot.weekday}-${slot.time}`} className="slot-chip">{WEEKDAY_NAMES_FR[slot.weekday]} {slot.time}</span>)}
              </dd></div>
              {s.status === 'active' && (
                <div><dt>Réservations à venir</dt><dd>{s.upcoming} — <a href={`/admin/reservations?q=${encodeURIComponent(s.phone)}`}>voir le planning du client</a></dd></div>
              )}
            </dl>

            <div className="actions sub-actions">
              {s.status === 'pending' && <>
                <ActionForm csrf={csrf} id={s.id} action="validate" status={status} className="btn btn-primary" label="✓ Valider (paiement reçu)"
                  confirm={`Valider l’abonnement de ${s.name} ? Les ${s.hours_per_week * s.weeks} réservations des ${s.weeks} semaines seront créées.`} />
                <ActionForm csrf={csrf} id={s.id} action="reject" status={status} className="btn btn-danger" label="Refuser"
                  confirm={`Refuser la demande de ${s.name} ?`} />
              </>}
              {s.status === 'active' && (
                <ActionForm csrf={csrf} id={s.id} action="cancel" status={status} className="btn btn-danger" label="Arrêter l’abonnement"
                  confirm={`Arrêter l’abonnement de ${s.name} ? Ses réservations à venir seront annulées.`} />
              )}
            </div>
          </section>
        );
      })}
    </>
  );
}
