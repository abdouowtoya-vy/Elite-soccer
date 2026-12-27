/**
 * WhatsApp Business Cloud API (Meta, officielle) — DÉSACTIVÉE par défaut
 * (WHATSAPP_ENABLED=false) car les messages envoyés par l'entreprise sont
 * payants. Le code est conservé pour une activation future.
 * Port de legacy-php/src/WhatsApp.php (le fournisseur non officiel
 * CallMeBot n'est pas repris).
 */
import 'server-only';
import { env } from '@/lib/env';

export type WaStatus = 'sent' | 'failed' | 'disabled';

/**
 * Envoie un message au responsable : texte (fenêtre de 24 h) ou modèle
 * approuvé avec params comme variables. Le jeton n'est jamais journalisé.
 */
export async function sendWhatsApp(text: string, templateName: string, params: string[]): Promise<WaStatus> {
  const cfg = env.whatsapp();
  if (!cfg.enabled || !cfg.phoneNumberId || !cfg.accessToken) return 'disabled';

  const payload = cfg.mode === 'text'
    ? { messaging_product: 'whatsapp', to: cfg.ownerNumber, type: 'text', text: { body: text } }
    : {
        messaging_product: 'whatsapp', to: cfg.ownerNumber, type: 'template',
        template: {
          name: templateName, language: { code: cfg.templateLang },
          components: [{ type: 'body', parameters: params.map((p) => ({ type: 'text', text: p })) }],
        },
      };

  const url = `https://graph.facebook.com/${encodeURIComponent(cfg.apiVersion)}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfg.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return 'sent';
    console.error(`[WhatsApp] échec HTTP ${res.status} : ${(await res.text()).slice(0, 500)}`);
  } catch (e) {
    console.error('[WhatsApp] erreur réseau', (e as Error).name);
  }
  return 'failed';
}
