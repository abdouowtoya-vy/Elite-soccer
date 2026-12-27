/**
 * Variables d'environnement côté serveur. Les secrets ne sont JAMAIS
 * préfixés NEXT_PUBLIC_ et ne partent donc jamais vers le navigateur.
 */
import 'server-only';

function required(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Variable d'environnement manquante : ${name}`);
  return v;
}

export const env = {
  supabaseUrl: () => required('SUPABASE_URL'),
  supabasePublishableKey: () => required('SUPABASE_PUBLISHABLE_KEY'),
  supabaseServiceKey: () => required('SUPABASE_SERVICE_ROLE_KEY'),
  vapidPublicKey: () => process.env.VAPID_PUBLIC_KEY ?? '',
  vapidPrivateKey: () => process.env.VAPID_PRIVATE_KEY ?? '',
  vapidSubject: () => process.env.VAPID_SUBJECT ?? 'mailto:admin@example.invalid',
  cronSecret: () => process.env.CRON_SECRET ?? '',
  whatsapp: () => ({
    enabled: process.env.WHATSAPP_ENABLED === 'true',
    apiVersion: process.env.WHATSAPP_API_VERSION || 'v22.0',
    phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID ?? '',
    accessToken: process.env.WHATSAPP_ACCESS_TOKEN ?? '',
    ownerNumber: process.env.WHATSAPP_OWNER_NUMBER || '22232439469',
    mode: (process.env.WHATSAPP_MODE === 'text' ? 'text' : 'template') as 'text' | 'template',
    templateName: process.env.WHATSAPP_TEMPLATE_NAME || 'nouvelle_reservation',
    cancelTemplateName: process.env.WHATSAPP_CANCEL_TEMPLATE_NAME || 'annulation_reservation',
    subscriptionTemplateName: process.env.WHATSAPP_SUBSCRIPTION_TEMPLATE_NAME || 'demande_abonnement',
    templateLang: process.env.WHATSAPP_TEMPLATE_LANG || 'fr',
  }),
};
