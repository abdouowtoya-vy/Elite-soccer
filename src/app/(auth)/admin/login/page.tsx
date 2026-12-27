/** Connexion à l'espace administrateur (Supabase Auth, e-mail + mot de passe). */
import { redirect } from 'next/navigation';
import { AdminTitle, CsrfField } from '@/components/admin/AdminShell';
import { takeFlashes, takeFormValues } from '@/features/admin/flash';
import { currentAdmin } from '@/features/authentication/admin';
import { pageContext } from '@/lib/request';

export const dynamic = 'force-dynamic';

export default async function Login() {
  if (await currentAdmin()) redirect('/admin');
  const { csrf } = await pageContext();
  const [flashes, values] = await Promise.all([takeFlashes(), takeFormValues()]);
  const error = flashes.find((f) => f.type === 'error')?.message ?? '';

  return (
    <>
      <AdminTitle>Connexion</AdminTitle>
      <form method="post" action="/api/admin/login" className="login-card" autoComplete="on">
        <h1>ELITE <strong>SOCCER</strong></h1>
        <p className="muted">Espace administrateur</p>

        {error && <div className="flash flash-error" role="alert">{error}</div>}

        <CsrfField token={csrf} />
        <label htmlFor="username">Identifiant (e-mail)</label>
        <input id="username" name="username" type="email" defaultValue={values?.username ?? ''} autoComplete="username" required autoFocus />

        <label htmlFor="password">Mot de passe</label>
        <input id="password" name="password" type="password" autoComplete="current-password" required />

        <button type="submit" className="btn btn-primary btn-block">Se connecter</button>
        <a className="back" href="/">← Retour au site</a>
      </form>
    </>
  );
}
