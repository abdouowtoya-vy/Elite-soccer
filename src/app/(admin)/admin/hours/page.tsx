/**
 * Horaires d'ouverture hebdomadaires. Une fermeture inférieure ou égale à
 * l'ouverture signifie « fermeture après minuit » (ex. 18:00 → 03:00).
 */
import { AdminTitle, CsrfField } from '@/components/admin/AdminShell';
import { Flashes } from '@/components/admin/Flashes';
import { takeFlashes, takeFormValues } from '@/features/admin/flash';
import { getOpeningHoursRows } from '@/features/booking/repo';
import { slotCount, type OpeningHour } from '@/features/booking/rules';
import { pageContext } from '@/lib/request';
import { hm, toMinutes, WEEKDAY_NAMES_FR } from '@/lib/time';

export const dynamic = 'force-dynamic';
const ORDER = [1, 2, 3, 4, 5, 6, 0]; // lundi → dimanche

export default async function Hours() {
  const { csrf } = await pageContext();
  const [rows, flashes, submitted] = await Promise.all([getOpeningHoursRows(), takeFlashes(), takeFormValues()]);
  const hours = new Map<number, OpeningHour>(rows.map((r) => [r.weekday, r]));
  // Réaffiche les valeurs saisies en cas d'erreur.
  if (submitted) {
    for (let d = 0; d <= 6; d++) {
      hours.set(d, { weekday: d, is_open: submitted[`is_open_${d}`] === '1', open_time: submitted[`open_${d}`] ?? '', close_time: submitted[`close_${d}`] ?? '' });
    }
  }

  return (
    <>
      <AdminTitle>Horaires d’ouverture</AdminTitle>
      <h1>Horaires d’ouverture</h1>
      <Flashes items={flashes} />

      <form method="post" action="/api/admin/hours/save" className="card">
        <CsrfField token={csrf} />
        <p className="muted">Créneaux d’une heure. Si la fermeture est plus tôt que l’ouverture, le complexe ferme après minuit (les créneaux de nuit restent rattachés à la journée).</p>

        <div className="table-wrap">
          <table className="table hours-table">
            <thead><tr><th>Jour</th><th>Ouvert</th><th>Ouverture</th><th>Fermeture</th><th>Créneaux</th></tr></thead>
            <tbody>
              {ORDER.map((d) => {
                const h = hours.get(d) ?? { weekday: d, is_open: false, open_time: '18:00', close_time: '03:00' };
                const valid = /^\d{2}:\d{2}/.test(h.open_time) && /^\d{2}:\d{2}/.test(h.close_time);
                const afterMidnight = valid && toMinutes(h.close_time) <= toMinutes(h.open_time);
                return (
                  <tr key={d}>
                    <td data-label="Jour"><strong>{WEEKDAY_NAMES_FR[d]}</strong></td>
                    <td data-label="Ouvert">
                      <label className="switch">
                        <input type="checkbox" name={`is_open_${d}`} value="1" defaultChecked={h.is_open} />
                        <span></span>
                      </label>
                    </td>
                    <td data-label="Ouverture"><input type="time" step={3600} name={`open_${d}`} defaultValue={hm(h.open_time)} required /></td>
                    <td data-label="Fermeture"><input type="time" step={3600} name={`close_${d}`} defaultValue={hm(h.close_time)} required /></td>
                    <td data-label="Créneaux">{h.is_open ? (valid ? `${slotCount(h)}${afterMidnight ? ' (après minuit)' : ''}` : '—') : 'Fermé'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="form-actions">
          <button type="submit" className="btn btn-primary">Enregistrer les horaires</button>
        </div>
      </form>
    </>
  );
}
