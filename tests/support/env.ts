/**
 * Charge .env.local pour les tests d'intégration et REFUSE toute base qui
 * n'est pas locale (127.0.0.1 / localhost) : on ne teste jamais en production.
 */
import { readFileSync, existsSync } from 'node:fs';

export function loadLocalEnv(): boolean {
  if (existsSync('.env.local')) {
    for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
      const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  }
  const url = process.env.SUPABASE_URL ?? '';
  return /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url);
}
