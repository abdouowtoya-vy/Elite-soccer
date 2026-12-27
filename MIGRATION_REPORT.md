# Rapport de migration — ELITE SOCCER v2

Branche : `migration/nextjs-supabase` (rien n'est fusionné dans `main`, rien n'est publié ni déployé).
Date : 27/12/2026.

## 1. Architecture

| | Avant (v1) | Après (v2) |
|---|---|---|
| Langage | PHP 8, sans framework | TypeScript strict, Next.js 16 (App Router), React 19 |
| Base | MySQL / MariaDB | PostgreSQL Supabase Free |
| Connexion admin | identifiant + bcrypt en session PHP | Supabase Auth (e-mail + mot de passe) + table `admin_users` |
| Hébergement | serveur PHP (Apache/Nginx) | Cloudflare Workers Free (OpenNext) |
| Notifications propriétaire | WhatsApp Cloud API (payant) ou CallMeBot | Web Push gratuit ; WhatsApp Cloud conservé mais désactivé |
| Tâches de fond | aucune | Cron Cloudflare toutes les 30 min (réessais + maintien de Supabase actif) |
| Sauvegardes | manuelles | GitHub Actions hebdomadaire chiffrée + export CSV dans l'admin |

Principe : le serveur Next fait tout le travail avec la clé `service_role`. Le navigateur n'a
aucun accès direct à la base : la RLS est active partout, sans aucune politique d'accès public.
Toutes les écritures importantes passent par des fonctions PostgreSQL atomiques.

## 2. Fonctionnalités conservées (vérifiées)

Le site public garde **le même HTML, CSS et JavaScript** que la v1 ; seules les adresses des API ont changé.
- Carrousel des installations, animations, menu, carte, liens WhatsApp `wa.me`.
- Réservation d'une heure, horaires 18h–03h par défaut et réglables jour par jour, 30 jours
  à l'avance, rafraîchissement toutes les 30 s.
- Les heures après minuit appartiennent à la soirée précédente. Téléphone mauritanien
  obligatoire. Fuseau Africa/Nouakchott.
- « Mes réservations » et annulation par le client jusqu'à 2 h avant, grâce à la clé
  secrète du navigateur. Seule l'empreinte de cette clé est stockée.
- Abonnement mensuel :
  - 80 000 MRU pour 2 h par semaine, puis 40 000 MRU par heure hebdomadaire, sans plafond ;
  - 4 semaines, choix de la date de début et des créneaux, demande en attente ;
  - lien WhatsApp pour envoyer la capture du paiement ;
  - validation, refus ou arrêt par l'admin.
- Admin en français, écrans identiques à la v1 :
  - tableau de bord (statistiques, planning du jour) ;
  - réservations (filtres, ajout, modification, annulation) ;
  - abonnements (pastille des demandes en attente) ;
  - clients (lien WhatsApp) et horaires.
- Français et arabe : RTL, police Cairo, langue mémorisée, même lien `?lang=`.
- PWA :
  - manifeste, icônes, installation Android et instructions iPhone, page hors ligne ;
  - le service worker ne met jamais en cache ni les API ni l'admin.

## 3. Changements visibles (à connaître)

1. **Connexion admin par e-mail** (Supabase Auth) au lieu de l'identifiant `admin`.
   Le nouveau compte est créé par vous (voir `docs/DEPLOIEMENT_GRATUIT.md`).
2. **Notifications par Web Push** sur le téléphone du propriétaire (carte « Notifications »
   du tableau de bord), à la place de WhatsApp Cloud. WhatsApp Cloud est payant ; son code est
   gardé mais désactivé.
3. **CallMeBot n'est pas repris** : c'est un service non officiel, exclu par la consigne
   « pas de bibliothèques WhatsApp non officielles ».
4. Ajouts :
   - **Exporter (CSV)** sur les pages Réservations et Clients ;
   - page **Administrateurs** : ajouter ou supprimer des comptes admin depuis l’admin
     (impossible de supprimer son propre compte ou le dernier admin) ;
   - sauvegarde hebdomadaire chiffrée ;
   - déconnexion automatique après 2 h d'inactivité.
5. Les anciennes adresses `.php` (`/index.php`, `/admin/login.php`…) redirigent vers les nouvelles.
6. Ouvrir la page de modification avec un numéro de réservation inexistant ramène à la
   liste, sans message d'erreur.

## 4. Base de données

- Fichiers : `supabase/migrations/20261227000001_schema.sql` (tables, contraintes, index, RLS)
  et `20261227000002_functions.sql` (fonctions atomiques, toutes en `search_path=''` et
  réservées au rôle `service_role`).
- **Double réservation impossible** : l'index unique partiel
  `(reservation_date, start_time) WHERE status = 'confirmed'` la bloque. Il s'applique aussi
  aux réservations admin et aux abonnements.
- **Validation d'abonnement atomique** : la demande est verrouillée (`FOR UPDATE`), puis les
  4 semaines sont créées en une seule transaction. S'il y a un conflit, tout est annulé.
  Une demande ne peut être validée qu'une fois.
- Notifications : table `notifications` avec `unique(kind, ref_id)`, donc pas de doublon ;
  3 essais au maximum.
- Reprise des données MySQL : `scripts/migration/mysql-to-postgres.mjs` (lecture seule sur MySQL),
  essayé sur la base d'aperçu locale. Voir `docs/MIGRATION_DONNEES.md`. **Aucune donnée réelle
  n'a été importée** et aucun client n'a été inventé.

## 5. Sécurité

| Point | Mesure |
|---|---|
| Secrets | `.env.local` et `.dev.vars` ignorés par git ; secrets Cloudflare en ligne ; aucune clé côté navigateur |
| Accès aux données | RLS sur toutes les tables ; `anon`/`authenticated` sans aucun droit (testé : refus 42501) |
| Admin | session Supabase vérifiée côté serveur + appartenance à `admin_users`, sur chaque page **et** chaque API |
| Force brute | 5 échecs / 15 min par IP (stocké en base) ; abonnements : 5 demandes / heure par IP |
| CSRF | jeton double (cookie + champ) et contrôle d'origine sur toutes les écritures |
| XSS | React échappe le contenu ; CSP avec nonce (aucun script non autorisé) |
| En-têtes | CSP, `X-Frame-Options: DENY`, `nosniff`, HSTS, `Referrer-Policy`, `Permissions-Policy` |
| Mots de passe | jamais en clair ; gérés par Supabase Auth (bcrypt) |
| Export CSV | réservé à l'admin ; formules Excel neutralisées |
| Sauvegardes | chiffrées GPG avant d'être stockées sur GitHub |

## 6. Résultats des tests (tous exécutés le 27/12/2026)

| Commande | Résultat |
|---|---|
| `npm run lint` | 0 erreur, 0 avertissement |
| `npm run typecheck` | 0 erreur |
| `npm test` (unitaires) | **38/38** |
| `npm run test:integration` (base PostgreSQL locale) | **10/10** |
| `npm run build` | réussi |
| `npm run test:e2e` (Chromium, ordinateur + mobile) sur `next start` | **18/18** |
| Mêmes tests E2E sur la version Cloudflare (`wrangler dev`, moteur workerd) | **18/18** |

Ce qui est couvert :
- **Unitaires** :
  - après minuit, limite de 30 jours, délai de 2 h, téléphones, prix proportionnel, 4 semaines ;
  - chiffrement Web Push, déchiffré par une bibliothèque indépendante, et signature VAPID ;
  - les traductions fr et ar ont les mêmes clés.
- **Intégration** :
  - 20 réservations simultanées du même créneau donnent exactement 1 succès ;
  - l'annulation libère le créneau ; la clé d'annulation n'est valable qu'une fois ;
  - un conflit pendant la validation d'abonnement annule tout ; 5 validations simultanées
    donnent 1 succès ;
  - la RLS refuse tout ; les doublons de notification sont bloqués ; les compteurs anti-abus marchent.
- **E2E** :
  - réservation puis annulation ; un autre visiteur ne voit pas « Mes réservations » ;
  - numéro étranger refusé, erreurs 422 et 419 ;
  - arabe RTL ; abonnement avec prix et lien `wa.me` ;
  - PWA : service worker, manifeste, page hors ligne ; en-têtes de sécurité ;
  - admin : accès refusé sans connexion (pages et API), mauvais mot de passe, connexion,
    ajout de réservation, validation d'abonnement, horaires, clients, recherche, export CSV,
    déconnexion.
- **Cloudflare local** : la tâche planifiée a réessayé une notification en échec.
- **Visuel** : captures de l'ancien et du nouveau site, ordinateur 1366 px et mobile 390 px,
  fr et ar :
  - différences limitées au chargement de la carte et au moment des animations ;
  - aucun débordement horizontal, aucune erreur console.

## 7. Points restants / non vérifiés

- **Pas encore testé en ligne** : rien n'est déployé. Il faut vos comptes Cloudflare et Supabase
  (gratuits), puis votre accord pour `npm run deploy`.
- **Web Push sur un vrai téléphone** : le chiffrement est vérifié par les tests, mais aucun envoi
  réel vers les serveurs de Google ou d'Apple n'a été fait (pas de déploiement HTTPS ni de
  téléphone abonné).
- **Temps de calcul Cloudflare** (limite gratuite par requête) : il ne peut pas être mesuré en
  local. À surveiller dans le tableau de bord Cloudflare après la mise en ligne. Le Worker pèse
  1,45 Mo compressé.
- WhatsApp Cloud n'a pas été testé avec Meta (désactivé, payant).
- La déconnexion après 2 h d'inactivité est codée mais n'a pas été testée automatiquement
  (il faudrait attendre 2 h).
- **À fournir par vous** :
  - l'e-mail de l'admin ;
  - l'adresse exacte, en français et en arabe (`addressAr` est vide) ;
  - les moyens de paiement à afficher ;
  - une relecture de l'arabe par une personne arabophone.
- `legacy-php/` sera à supprimer seulement après validation de la v2 et avec votre accord.

## 8. Fichiers

- Déplacé (sans modification) : `public/ src/ bin/ config/ database/` → `legacy-php/`.
- Nouveaux :
  - application dans `src/` ;
  - schéma dans `supabase/migrations/` ;
  - `scripts/` (clés VAPID, reprise des données) ;
  - `tests/` ;
  - configuration : `package.json`, `tsconfig.json`, `next.config.ts`, `wrangler.jsonc`,
    `open-next.config.ts`, `worker.ts`, `eslint.config.mjs`, `vitest.config.ts`,
    `playwright.config.ts`, `.env.example` ;
  - `.github/workflows/backup.yml` ;
  - `public/_headers` et `public/admin-manifest.webmanifest` ;
  - documentation dans `docs/`.
- Copiés de la v1 dans `public/` puis adaptés :
  - `assets/js/main.js` : adresses des API, enregistrement du service worker,
    invite d'installation ;
  - `assets/js/admin.js` : adresse des créneaux, module Web Push ;
  - `sw.js` : version du cache, réception des notifications.
  - Le CSS, les images et `offline.html` sont repris tels quels.
- Modifiés : `README.md`, `.gitignore`.

## 9. Prêt pour la mise en ligne ?

Oui, pour un **premier essai** : le code se construit pour Cloudflare et fonctionne dans le moteur
Cloudflare en local. Il reste à :
1. créer les comptes gratuits ;
2. suivre `docs/DEPLOIEMENT_GRATUIT.md` ;
3. donner votre accord pour le déploiement ;
4. faire un essai réel (réservation, notification sur le téléphone).
