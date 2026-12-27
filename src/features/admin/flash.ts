/**
 * Messages flash de l'admin (affichés une seule fois après une redirection)
 * et valeurs saisies à réafficher en cas d'erreur de formulaire.
 */
import 'server-only';
import { headers } from 'next/headers';
import type { NextRequest, NextResponse } from 'next/server';
import { seeOther } from '@/lib/http';

export interface Flash { type: 'success' | 'error' | 'info'; message: string }
interface FlashPayload { f: Flash[]; v?: Record<string, string> }

async function read(): Promise<FlashPayload> {
  const raw = (await headers()).get('x-flash');
  if (!raw) return { f: [] };
  try {
    const p = JSON.parse(decodeURIComponent(raw)) as FlashPayload;
    return { f: Array.isArray(p.f) ? p.f.filter((x) => typeof x?.message === 'string').slice(0, 5) : [], v: p.v && typeof p.v === 'object' ? p.v : undefined };
  } catch {
    return { f: [] };
  }
}

export async function takeFlashes(): Promise<Flash[]> {
  return (await read()).f;
}

/** Valeurs du formulaire renvoyées après une erreur. */
export async function takeFormValues(): Promise<Record<string, string> | undefined> {
  return (await read()).v;
}

/** Redirection 303 (après POST) avec message flash et valeurs éventuelles. */
export function redirectWithFlash(req: NextRequest, path: string, flashes: Flash[], values?: Record<string, string>): NextResponse {
  const res = seeOther(path);
  if (flashes.length || values) {
    res.cookies.set('es_flash', encodeURIComponent(JSON.stringify({ f: flashes, v: values })), {
      httpOnly: true, sameSite: 'lax', secure: req.nextUrl.protocol === 'https:', path: '/', maxAge: 60,
    });
  }
  return res;
}
