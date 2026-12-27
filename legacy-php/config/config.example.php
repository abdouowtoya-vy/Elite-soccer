<?php
/**
 * ELITE SOCCER — Configuration
 *
 * Copier ce fichier en config/config.php puis renseigner les valeurs.
 * config.php ne doit jamais être publié (il contient des secrets).
 */

return [

    // --- Application ---------------------------------------------------
    'app' => [
        'name'        => 'ELITE SOCCER',
        'url'         => 'https://www.elitesoccer.mr', // sans / final
        'timezone'    => 'Africa/Nouakchott',
        'debug'       => false,   // true uniquement en local
        'days_ahead'  => 30,      // réservation possible jusqu'à J+30
        'cancel_hours_before' => 2, // le client peut annuler en ligne jusqu'à 2 h avant le match
    ],

    // --- Abonnement mensuel (affiché dans la section Réservation) -------
    'subscription' => [
        'enabled'        => true,
        'price'          => 80000,  // prix d'un mois pour la formule de base, en MRU
        'hours_per_week' => 2,      // heures par semaine de la formule de base (minimum)
        'max_hours_per_week' => null, // null = pas de limite fixe (au plus les heures d'ouverture de la semaine)
        // Prix proportionnel : chaque heure hebdomadaire en plus coûte price / hours_per_week
        // (ici 80 000 / 2 = 40 000 MRU par mois).
    ],

    // --- Base de données -----------------------------------------------
    'db' => [
        'host'     => '127.0.0.1',
        'port'     => 3306,
        'name'     => 'elite_soccer',
        'user'     => 'elite_soccer',
        'password' => 'CHANGER_MOI',
    ],

    // --- Coordonnées affichées sur le site -----------------------------
    'contact' => [
        'phone'       => '+222 32 43 94 69',   // affiché
        'whatsapp'    => '22232439469',        // pour le lien wa.me (chiffres uniquement)
        'address'     => 'Tevragh Zeina, Nouakchott, Mauritanie',
        'address_ar'  => '',                   // adresse en arabe (vide = adresse française)
        // Lien d'intégration : Google Maps > Partager > Intégrer une carte > copier l'URL du src
        'map_embed'   => 'https://www.google.com/maps?q=18.1434068,-15.9921006&z=17&hl=fr&output=embed',
        // Lien « itinéraire » vers le terrain (ouvre l'application Maps sur mobile)
        'map_link'    => 'https://www.google.com/maps/dir/?api=1&destination=18.1434068,-15.9921006',
    ],

    // --- WhatsApp Business Cloud API -----------------------------------
    'whatsapp' => [
        'enabled'          => false,           // passer à true une fois configuré
        // 'meta' = WhatsApp Business Cloud API (officiel)
        // 'callmebot' = service gratuit CallMeBot (usage personnel, idéal pour démarrer)
        'provider'         => 'meta',
        'callmebot_apikey' => '',              // clé reçue de CallMeBot sur WhatsApp
        'api_version'      => 'v22.0',
        'phone_number_id'  => '',              // ID du numéro professionnel (Meta)
        'access_token'     => '',              // jeton permanent d'utilisateur système
        'owner_number'     => '22232439469',   // numéro du responsable (+222 32 43 94 69), format international sans +
        // 'template' (recommandé, fonctionne toujours) ou 'text' (fenêtre de 24 h uniquement)
        'mode'             => 'template',
        'template_name'    => 'nouvelle_reservation',
        'cancel_template_name' => 'annulation_reservation', // modèle Meta pour les annulations
        'subscription_template_name' => 'demande_abonnement', // modèle Meta pour les demandes d'abonnement
        'template_lang'    => 'fr',
    ],
];
