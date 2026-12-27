/**
 * Point d'entrée du Worker Cloudflare : l'application Next.js (OpenNext)
 * + la tâche planifiée gratuite (Cron Trigger) qui appelle /api/cron.
 */
// @ts-expect-error fichier généré par « opennextjs-cloudflare build »
import { default as handler } from './.open-next/worker.js';

interface Env { CRON_SECRET?: string; [key: string]: unknown }

const worker = {
  fetch: handler.fetch,
  async scheduled(_event: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) {
    if (!env.CRON_SECRET) return;
    const req = new Request('https://worker.internal/api/cron', {
      method: 'POST', headers: { authorization: `Bearer ${env.CRON_SECRET}` },
    });
    ctx.waitUntil(handler.fetch(req, env, ctx));
  },
};

export default worker;

// @ts-expect-error fichier généré par « opennextjs-cloudflare build »
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from './.open-next/worker.js';
