# Mise en ligne gratuite — Supabase Free + Cloudflare Workers Free

Aucune étape ne demande de carte bancaire. Si un écran en réclame une, **arrêtez-vous** :
ce n'est pas nécessaire pour ce projet (n'activez ni R2, ni Workers Paid, ni Supabase Pro).

## 1. Supabase (base de données et connexion admin)

(Seul le **premier** admin se crée ici. Les suivants s’ajoutent ensuite depuis la page
*Administrateurs* de l’admin.)

1. Créez un compte sur supabase.com (« Continue with GitHub »), puis un projet
   **Free**, région la plus proche (ex. `eu-west`). Notez le mot de passe de la base.
2. *SQL Editor* : collez puis exécutez `supabase/migrations/20261227000001_schema.sql`,
   puis `supabase/migrations/20261227000002_functions.sql`.
3. *Authentication › Sign In / Providers* : **désactivez « Allow new users to sign up »**
   (personne ne peut créer de compte lui-même).
4. *Authentication › Users › Add user* : e-mail du propriétaire + mot de passe fort
   (12 caractères ou plus), cochez *Auto Confirm User*.
5. *SQL Editor* : donnez-lui le rôle admin :
   ```sql
   insert into public.admin_users (user_id, label)
   select id, 'Propriétaire' from auth.users where email = 'EMAIL-DU-PROPRIETAIRE';
   ```
6. *Project Settings › API Keys* : notez l'URL du projet, la clé **publishable**
   et la clé **secret / service_role** (à garder secrète).

Créez un second projet Free (« elite-soccer-test ») pour les essais si vous le souhaitez :
l'offre gratuite en autorise deux.

> Supabase Free met le projet en pause après 7 jours sans activité. La tâche planifiée
> Cloudflare (toutes les 30 min) interroge la base pour l'éviter. Supabase Free ne fait
> pas de sauvegarde : voir l'étape 5.

## 2. Clés Web Push et secret de la tâche planifiée

```bash
npm run vapid            # affiche VAPID_PUBLIC_KEY et VAPID_PRIVATE_KEY
openssl rand -hex 32     # valeur pour CRON_SECRET
```

## 3. Cloudflare Workers (hébergement)

1. Créez un compte sur cloudflare.com (offre Free).
2. Sur l'ordinateur, dans le dossier du projet :
   ```bash
   npx wrangler login
   npx wrangler secret put SUPABASE_URL
   npx wrangler secret put SUPABASE_PUBLISHABLE_KEY
   npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
   npx wrangler secret put VAPID_PUBLIC_KEY
   npx wrangler secret put VAPID_PRIVATE_KEY
   npx wrangler secret put VAPID_SUBJECT        # ex. mailto:adresse-du-proprietaire
   npx wrangler secret put CRON_SECRET
   ```
   (Le premier `secret put` crée le Worker « elite-soccer » s'il n'existe pas.)
3. Mise en ligne — **uniquement après accord** :
   ```bash
   npm run deploy
   ```
   Le site est alors servi en HTTPS sur `https://elite-soccer.<votre-compte>.workers.dev`.
   Un nom de domaine personnel est possible plus tard, mais il est payant (achat du domaine).
4. Vérifiez : page d'accueil, une réservation test (puis annulez-la), connexion à `/admin`.

**Limites de l'offre gratuite** : 100 000 requêtes par jour, et un temps de calcul limité par
requête. Au-delà, Cloudflare renvoie une erreur ; il ne facture jamais. Les images, CSS et JS
ne sont pas comptés. Le Worker pèse 1,45 Mo compressé (sous la limite). La tâche planifiée
`*/30 * * * *` consomme 48 requêtes par jour.

## 4. Notifications sur le téléphone du propriétaire

1. Sur le téléphone, ouvrez le site, puis `/admin`, et connectez-vous.
2. Sur **iPhone** : *Partager › Sur l'écran d'accueil*, puis ouvrez l'admin depuis l'icône
   (Apple n'autorise les notifications web que dans ce mode, iOS 16.4 ou plus récent).
3. Tableau de bord › carte « Notifications » › **Activer**, et acceptez la demande.

Le téléphone reçoit alors : nouvelle réservation, annulation par un client, demande
d'abonnement. Une notification échouée est réessayée (3 fois au maximum, sur 24 h).

## 5. Sauvegardes hebdomadaires (gratuites)

Le fichier `.github/workflows/backup.yml` fait chaque lundi une copie complète de la base.
La copie est **chiffrée** (le dépôt est public) et conservée 90 jours dans GitHub.

1. Créez une paire de clés GPG sur votre ordinateur : `gpg --quick-generate-key "Elite Soccer sauvegarde"`.
   Gardez la clé privée en lieu sûr : sans elle, on ne peut pas relire les sauvegardes.
2. `gpg --armor --export "Elite Soccer sauvegarde"` → secret GitHub `BACKUP_GPG_PUBLIC_KEY`.
3. Supabase › *Connect* › chaîne **Session pooler** (avec le mot de passe de la base)
   → secret GitHub `SUPABASE_DB_URL`.
4. GitHub › *Actions* › « Sauvegarde Supabase » › *Run workflow* pour tester.

Sans ces deux secrets, la tâche ne fait rien. En complément, l'admin propose
**Exporter (CSV)** sur les pages Réservations et Clients.

Restaurer une sauvegarde :
```bash
gpg --decrypt elite-soccer-AAAA-MM-JJ.dump.gpg > sauvegarde.dump
pg_restore --clean --if-exists --no-owner -d "CHAINE-DE-CONNEXION" sauvegarde.dump
```

## 6. WhatsApp Business Cloud (facultatif, payant)

Le code est conservé mais **désactivé** (`WHATSAPP_ENABLED=false`) : Meta facture les messages
de modèle. Pour l'activer plus tard : `wrangler secret put WHATSAPP_PHONE_NUMBER_ID`,
`WHATSAPP_ACCESS_TOKEN`, puis passer `WHATSAPP_ENABLED` à `"true"` dans `wrangler.jsonc`.
Les modèles attendus sont `nouvelle_reservation`, `annulation_reservation` et `demande_abonnement`
(voir le cahier des charges). Les liens `wa.me` du site, eux, restent gratuits et actifs.
