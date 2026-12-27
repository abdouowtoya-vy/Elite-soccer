import type { Flash } from '@/features/admin/flash';

export function Flashes({ items }: { items: Flash[] }) {
  return <>{items.map((f, i) => <div key={i} className={`flash flash-${f.type}`} role="status">{f.message}</div>)}</>;
}
