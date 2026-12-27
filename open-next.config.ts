// Configuration OpenNext pour Cloudflare Workers (offre gratuite).
// Pas de cache incrémental R2/KV : toutes les pages sont dynamiques
// (disponibilités toujours à jour) et R2 demande une carte bancaire.
import { defineCloudflareConfig } from '@opennextjs/cloudflare';

export default defineCloudflareConfig({});
