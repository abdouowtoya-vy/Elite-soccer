/** Comptes administrateurs : liste, ajout et suppression. */
import { AdminTitle, CsrfField } from '@/components/admin/AdminShell';
import { Flashes } from '@/components/admin/Flashes';
import { takeFlashes, takeFormValues } from '@/features/admin/flash';
import { listAdmins, PASSWORD_MAX, PASSWORD_MIN } from '@/features/admin/admins';
import { requireAdmin } from '@/features/authentication/admin';
import { pageContext } from '@/lib/request';
import { formatDateTimeFr } from '@/lib/time';

export const dynamic = 'force-dynamic';

export default async function Admins() {
  const me = await requireAdmin();
  const { csrf } = await pageContext();
  const [admins, flashes, values] = await Promise.all([listAdmins(), takeFlashes(), takeFormValues()]);

  return (
    <>
      <AdminTitle>Administrateurs</AdminTitle>
      <h1>Administrateurs</h1>
      <Flashes items={flashes} />

      <section className="card">
        <div className="card-head"><h2>Comptes ({admins.length})</h2></div>
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Nom</th><th>E-mail</th><th>Créé le</th><th>Dernière connexion</th><th></th></tr></thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a.id}>
                  <td data-label="Nom"><strong>{a.label ?? '—'}</strong>{a.id === me.id && <> <span className="badge">Vous</span></>}</td>
                  <td data-label="E-mail">{a.email}</td>
                  <td data-label="Créé le">{formatDateTimeFr(a.createdAt)}</td>
                  <td data-label="Dernière connexion">{a.lastSignInAt ? formatDateTimeFr(a.lastSignInAt) : 'Jamais'}</td>
                  <td data-label="" className="actions">
                    {a.id !== me.id && admins.length > 1 && (
                      <form method="post" action="/api/admin/admins/remove" data-confirm={`Supprimer le compte ${a.email} ? Cette personne ne pourra plus se connecter.`}>
                        <CsrfField token={csrf} />
                        <input type="hidden" name="id" value={a.id} />
                        <button type="submit" className="btn btn-danger btn-sm">Supprimer</button>
                      </form>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <form method="post" action="/api/admin/admins/create" className="card form-grid" autoComplete="off">
        <h2 className="full">Ajouter un administrateur</h2>
        <CsrfField token={csrf} />
        <label>Nom (facultatif)
          <input name="label" defaultValue={values?.label} maxLength={60} placeholder="Ex. Ahmed — gérant" />
        </label>
        <label>E-mail (sert d’identifiant)
          <input name="email" type="email" defaultValue={values?.email} required maxLength={254} autoComplete="off" />
        </label>
        <label>Mot de passe
          <input name="password" type="password" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" />
          <small className="muted">Au moins {PASSWORD_MIN} caractères.</small>
        </label>
        <label>Confirmer le mot de passe
          <input name="password_confirm" type="password" required minLength={PASSWORD_MIN} maxLength={PASSWORD_MAX} autoComplete="new-password" />
        </label>
        <div className="full form-actions">
          <button type="submit" className="btn btn-primary">Créer le compte</button>
        </div>
        <p className="full muted small">Le nouvel administrateur a les mêmes droits que vous : réservations, abonnements, clients, horaires et comptes.</p>
      </form>
    </>
  );
}
