/**
 * Ajout (sans id) ou modification (?id=) d'une réservation.
 * Mêmes garanties anti-doublon que la réservation en ligne.
 */
import { redirect } from 'next/navigation';
import { AdminTitle, CsrfField } from '@/components/admin/AdminShell';
import { Flashes } from '@/components/admin/Flashes';
import { takeFlashes, takeFormValues } from '@/features/admin/flash';
import { findReservation, slotsForDate } from '@/features/booking/repo';
import { pageContext } from '@/lib/request';
import { formatPhone } from '@/lib/phone';
import { formatDateTimeFr, nowInBusinessTz, parseDate } from '@/lib/time';

export const dynamic = 'force-dynamic';

export default async function ReservationForm({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { csrf } = await pageContext();
  const id = Math.trunc(Number(sp.id) || 0);
  const existing = id ? await findReservation(id) : null;
  if (id && !existing) redirect('/admin/reservations');
  const isEdit = existing !== null;

  const submitted = await takeFormValues();
  const values = {
    name: existing?.name ?? '',
    phone: existing ? formatPhone(existing.phone) : '',
    date: existing?.reservation_date ?? parseDate(sp.date) ?? nowInBusinessTz().today,
    time: existing?.start_time ?? sp.time ?? '',
    notes: existing?.notes ?? '',
    status: existing?.status ?? 'confirmed',
    ...(submitted ?? {}),
  };
  const flashes = await takeFlashes();
  const slots = await slotsForDate(parseDate(values.date) ?? nowInBusinessTz().today, true);
  const title = isEdit ? 'Modifier la réservation' : 'Nouvelle réservation';

  return (
    <>
      <AdminTitle>{title}</AdminTitle>
      <div className="page-head">
        <h1>{title}</h1>
        <a className="btn btn-light" href="/admin/reservations">← Retour</a>
      </div>
      <Flashes items={flashes} />

      <form method="post" action="/api/admin/reservations/save" className="card form-grid" id="reservation-form" data-exclude={isEdit ? id : ''}>
        <CsrfField token={csrf} />
        {isEdit && <input type="hidden" name="id" value={id} />}

        <label>Nom du client
          <input name="name" defaultValue={values.name} required maxLength={80} />
        </label>

        <label>Téléphone / WhatsApp (mauritanien)
          <input name="phone" type="tel" defaultValue={values.phone} required maxLength={20} placeholder="22 33 44 55" />
        </label>

        <label>Date
          <input name="date" type="date" id="res-date" defaultValue={values.date} required />
        </label>

        <label>Heure
          <select name="time" id="res-time" required defaultValue={values.time}>
            <option value="">— Choisir —</option>
            {slots.map((s) => {
              const mine = isEdit && s.status === 'booked' && s.reservation?.id === id;
              const taken = s.status === 'booked' && !mine;
              const label = s.time + (s.night ? ' (nuit)' : '')
                + (taken ? ` — occupé : ${s.reservation!.name}` : '')
                + (s.status === 'past' ? ' — passé' : '');
              return <option key={s.time} value={s.time} disabled={taken}>{label}</option>;
            })}
          </select>
          <small className="muted" id="res-time-help">{slots.length ? '' : 'Fermé ce jour-là.'}</small>
        </label>

        {isEdit && (
          <label>Statut
            <select name="status" defaultValue={values.status}>
              <option value="confirmed">Confirmée</option>
              <option value="cancelled">Annulée</option>
            </select>
          </label>
        )}

        <label className="full">Notes internes (facultatif)
          <input name="notes" defaultValue={values.notes} maxLength={255} placeholder="Ex. payé d’avance, tournoi…" />
        </label>

        <div className="full form-actions">
          <button type="submit" className="btn btn-primary">{isEdit ? 'Enregistrer' : 'Ajouter la réservation'}</button>
        </div>
      </form>

      {isEdit && (
        <p className="muted small">
          Créée le {formatDateTimeFr(existing.created_at)} ({existing.source === 'online' ? 'en ligne' : 'par l’administrateur'}).
          {existing.status === 'cancelled' && existing.cancelled_by === 'client' && <><br />Annulée en ligne par le client.</>}
        </p>
      )}
    </>
  );
}
