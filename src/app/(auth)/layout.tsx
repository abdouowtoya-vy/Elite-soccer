/** Mise en page de la connexion admin (sans menu). */
import type { ReactNode } from 'react';
import { AdminHtml } from '@/components/admin/AdminShell';
import { pageContext } from '@/lib/request';

export default async function AuthLayout({ children }: { children: ReactNode }) {
  const { nonce } = await pageContext();
  return <AdminHtml nonce={nonce} bodyClass="login-page">{children}</AdminHtml>;
}
