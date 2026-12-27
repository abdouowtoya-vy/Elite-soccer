/**
 * GET /api/admin/export?type=reservations|clients — export CSV (admin).
 * Sauvegarde simple et gratuite, à ouvrir dans Excel / LibreOffice.
 */
import type { NextRequest } from 'next/server';
import { json } from '@/lib/http';
import { serviceClient } from '@/lib/supabase/admin';
import { currentAdmin } from '@/features/authentication/admin';

export const dynamic = 'force-dynamic';
const PAGE = 1000;

/** Cellule CSV sûre (guillemets, et neutralise les formules Excel « =+-@ »). */
function cell(v: unknown): string {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

async function all(table: string, select: string, order: string) {
  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await serviceClient().from(table).select(select).order(order).range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as unknown as Record<string, unknown>[]));
    if (!data || data.length < PAGE) return rows;
  }
}

export async function GET(req: NextRequest) {
  if (!(await currentAdmin())) return json({ error: 'Non autorisé.' }, 401);
  const type = req.nextUrl.searchParams.get('type') === 'clients' ? 'clients' : 'reservations';

  let header: string[];
  let lines: unknown[][];
  if (type === 'clients') {
    const rows = await all('customers', 'id,name,phone,created_at', 'id');
    header = ['id', 'nom', 'telephone', 'cree_le'];
    lines = rows.map((r) => [r.id, r.name, r.phone, r.created_at]);
  } else {
    const rows = await all('reservations', 'id,reservation_date,start_time,status,source,notes,cancelled_by,subscription_id,created_at,customers(name,phone)', 'id');
    header = ['id', 'date', 'heure', 'statut', 'origine', 'notes', 'annulee_par', 'abonnement', 'cree_le', 'client', 'telephone'];
    lines = rows.map((r) => {
      const c = r.customers as { name: string; phone: string };
      return [r.id, r.reservation_date, String(r.start_time).slice(0, 5), r.status, r.source, r.notes, r.cancelled_by, r.subscription_id, r.created_at, c.name, c.phone];
    });
  }
  // Séparateur « ; » et BOM UTF-8 : s'ouvre correctement dans Excel en français.
  const csv = '\uFEFF' + [header, ...lines].map((l) => l.map(cell).join(';')).join('\r\n') + '\r\n';
  const day = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="elite-soccer-${type}-${day}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
