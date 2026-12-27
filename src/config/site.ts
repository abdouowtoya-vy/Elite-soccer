/**
 * Réglages du site (non secrets), repris de legacy-php/config/config.example.php.
 * Les secrets (clés Supabase, VAPID, WhatsApp) sont dans les variables
 * d'environnement : voir .env.example.
 */
export const site = {
  name: 'ELITE SOCCER',
  timezone: 'Africa/Nouakchott',
  /** Réservation possible jusqu'à J+30. */
  daysAhead: 30,
  /** Le client peut annuler en ligne jusqu'à 2 h avant le match. */
  cancelHoursBefore: 2,

  subscription: {
    enabled: true,
    /** Prix d'un mois pour la formule de base, en MRU. */
    price: 80000,
    /** Heures par semaine de la formule de base (minimum). */
    hoursPerWeek: 2,
    /** null = pas de limite fixe (au plus les heures d'ouverture de la semaine). */
    maxHoursPerWeek: null as number | null,
  },

  contact: {
    phone: '+222 32 43 94 69',
    whatsapp: '22232439469',
    address: 'Tevragh Zeina, Nouakchott, Mauritanie',
    addressAr: '',
    mapEmbed: 'https://www.google.com/maps?q=18.1434068,-15.9921006&z=17&hl=fr&output=embed',
    mapLink: 'https://www.google.com/maps/dir/?api=1&destination=18.1434068,-15.9921006',
  },
} as const;
