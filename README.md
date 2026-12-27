# ELITE SOCCER

Site web du complexe sportif ELITE SOCCER à Nouakchott. Il présente les installations, permet de
réserver le terrain en ligne et de demander un abonnement mensuel, et propose un espace
administrateur (réservations, abonnements, clients, horaires). Il fonctionne en français et en
arabe et s'installe comme une application (PWA).

**Version 2 :** Next.js + TypeScript, base Supabase et hébergement Cloudflare Workers.
Tout est sur des offres **gratuites**, sans carte bancaire. L'ancienne version PHP/MySQL est
conservée, intacte, dans [`legacy-php/`](legacy-php/).

| Document | Contenu |
|---|---|
| [MIGRATION_REPORT.md](MIGRATION_REPORT.md) | Rapport de migration : ce qui a changé, tests, points restants |
| [docs/DEPLOIEMENT_GRATUIT.md](docs/DEPLOIEMENT_GRATUIT.md) | Mise en ligne pas à pas (Supabase Free + Cloudflare Workers Free) |
| [docs/MIGRATION_DONNEES.md](docs/MIGRATION_DONNEES.md) | Reprise des données MySQL, sauvegardes, retour arrière |
| [docs/CAHIER_DES_CHARGES.md](docs/CAHIER_DES_CHARGES.md) | Conception d'origine (règles métier) |

## Technologies

| Rôle | Outil | Coût |
|---|---|---|
| Site et API | Next.js 16 (App Router), React 19, TypeScript strict | gratuit |
| Hébergement | Cloudflare Workers Free via OpenNext | gratuit (100 000 requêtes/jour) |
| Base de données et connexion admin | Supabase Free (PostgreSQL + Auth) | gratuit (500 Mo) |
| Notifications au propriétaire | Web Push (standard du navigateur, clés VAPID) | gratuit |
| Paiement des abonnements | lien WhatsApp `wa.me` (capture d'écran envoyée à la main) | gratuit |
| Sauvegardes | GitHub Actions (dépôt public) | gratuit |

## Démarrer en local

Prérequis : Node.js 22 ou plus récent et un projet Supabase (celui de test, ou une pile locale).

```bash
npm install
cp .env.example .env.local      # puis remplir les valeurs (voir docs/DEPLOIEMENT_GRATUIT.md)
npm run vapid                   # génère les clés Web Push à coller dans .env.local
npm run dev                     # http://localhost:3000  — admin : /admin
```

Les tables se créent en exécutant, dans l'ordre, les fichiers de `supabase/migrations/`
(éditeur SQL de Supabase).

## Commandes

| Commande | Rôle |
|---|---|
| `npm run dev` | serveur de développement |
| `npm run build` / `npm start` | version de production (Node) |
| `npm run lint` / `npm run typecheck` | contrôle du code |
| `npm test` | tests unitaires (règles de réservation, prix, chiffrement Web Push, traductions) |
| `npm run test:integration` | tests sur une base **locale** : double réservation, RLS, validation d'abonnement… |
| `npm run test:e2e` | tests dans le navigateur (Chromium), ordinateur et mobile |
| `npm run preview` | construit et lance la version Cloudflare en local (moteur workerd) |
| `npm run deploy` | met en ligne sur Cloudflare (**seulement après accord**) |

Les tests d'intégration et E2E refusent toute base qui n'est pas sur `localhost` / `127.0.0.1`,
pour ne jamais toucher aux vraies données.

## Organisation

```text
src/app/            pages (site, admin, connexion) et API (src/app/api/…)
src/features/       règles métier : réservation, abonnements, admin, connexion
src/services/       notifications : Web Push, WhatsApp Cloud (désactivé)
src/lib/            dates (fuseau Nouakchott), téléphone, sécurité HTTP, clients Supabase
src/i18n/           traductions fr / ar
src/proxy.ts        en-têtes de sécurité (CSP), jeton CSRF, langue, session admin
public/             CSS, JS, images, manifeste, service worker (repris de la version PHP)
supabase/migrations schéma PostgreSQL, contraintes, sécurité RLS, fonctions atomiques
scripts/migration/  reprise des données MySQL → Supabase
tests/              unit / integration / e2e
legacy-php/         ancienne version PHP (conservée)
```

## Sécurité, en bref

- Aucun secret dans le dépôt : `.env.local` et `.dev.vars` sont ignorés par git ;
  en ligne, les secrets sont des « secrets » Cloudflare.
- La clé `service_role` de Supabase reste sur le serveur. Le navigateur ne parle jamais
  directement à la base, et toutes les tables refusent l'accès public (RLS).
- La double réservation est impossible : un index unique dans PostgreSQL l'empêche,
  même pour deux demandes envoyées à la même seconde.
- Admin : compte Supabase Auth (e-mail + mot de passe), vérifié côté serveur à chaque page
  et à chaque action. 5 essais maximum par 15 minutes, déconnexion après 2 h d'inactivité.
