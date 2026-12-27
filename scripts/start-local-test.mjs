#!/usr/bin/env node
/**
 * Lance la version de production (next start) branchée sur la base de TEST
 * locale (.env.local), même si .env.production.local (vraie base) existe :
 * les variables déjà présentes dans l'environnement priment sur les fichiers .env.
 * Utilisé par les tests E2E : ils ne doivent jamais écrire dans la vraie base.
 */
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';

const env = { ...process.env };
for (const line of readFileSync('.env.local', 'utf8').split('\n')) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (m) env[m[1]] = m[2];
}
const url = new URL(env.SUPABASE_URL ?? '');
if (!['127.0.0.1', 'localhost'].includes(url.hostname)) {
  console.error('Refus : .env.local ne pointe pas vers une base locale.');
  process.exit(1);
}
const port = process.argv[2] ?? '3100';
spawn('npx', ['next', 'start', '-p', port], { env, stdio: 'inherit' }).on('exit', (code) => process.exit(code ?? 0));
