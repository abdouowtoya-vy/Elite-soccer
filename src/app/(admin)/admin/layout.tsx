/** Espace admin : barre de menu commune. L'accès est vérifié côté serveur. */
import type { ReactNode } from 'react';
import { headers } from 'next/headers';
import { AdminHtml, CsrfField } from '@/components/admin/AdminShell';
import { requireAdmin } from '@/features/authentication/admin';
import { pendingCount } from '@/features/subscriptions/repo';
import { pageContext } from '@/lib/request';

const MENU: [string, string, string][] = [
  ['dashboard', '/admin', 'Tableau de bord'],
  ['reservations', '/admin/reservations', 'Réservations'],
  ['subscriptions', '/admin/subscriptions', 'Abonnements'],
  ['clients', '/admin/clients', 'Clients'],
  ['hours', '/admin/hours', 'Horaires'],
  ['admins', '/admin/admins', 'Administrateurs'],
];

function activeKey(path: string): string {
  if (path.startsWith('/admin/reservations')) return 'reservations';
  if (path.startsWith('/admin/subscriptions')) return 'subscriptions';
  if (path.startsWith('/admin/clients')) return 'clients';
  if (path.startsWith('/admin/hours')) return 'hours';
  if (path.startsWith('/admin/admins')) return 'admins';
  return 'dashboard';
}

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const admin = await requireAdmin();
  const { nonce, csrf } = await pageContext();
  const path = (await headers()).get('x-pathname') ?? '/admin';
  const active = activeKey(path);
  const pending = await pendingCount();

  return (
    <AdminHtml nonce={nonce}>
      <header className="topbar">
        <a className="brand" href="/admin">ELITE <strong>SOCCER</strong> <small>Admin</small></a>
        <nav className="menu">
          {MENU.map(([key, href, label]) => (
            <a key={key} href={href} className={active === key ? 'active' : ''}>
              {label}
              {key === 'subscriptions' && pending > 0 && <> <span className="menu-badge" title="Demandes en attente">{pending}</span></>}
            </a>
          ))}
        </nav>
        <form method="post" action="/api/admin/logout" className="logout">
          <CsrfField token={csrf} />
          <button type="submit" title={`Connecté : ${admin.email}`}>Déconnexion</button>
        </form>
      </header>
      <main className="page">{children}</main>
    </AdminHtml>
  );
}
