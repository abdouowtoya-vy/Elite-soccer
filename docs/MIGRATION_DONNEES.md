# Reprise des données MySQL → Supabase, et retour arrière

La base MySQL d'origine n'est **jamais modifiée** : le script la lit en mode lecture seule.
Rien n'est importé dans Supabase sans accord explicite.

## 1. Sauvegarde de la base d'origine (avant tout)

```bash
mysqldump --single-transaction --routines --triggers -u UTILISATEUR -p elite_soccer > backup-elite_soccer.sql
```
Vérifiez la sauvegarde en la restaurant dans une base **temporaire**, puis comparez les nombres de lignes
(`SELECT COUNT(*)` sur `customers`, `reservations`, `subscriptions`, `subscription_slots`,
`opening_hours`, `admins`). Gardez ce fichier hors du dépôt.

## 2. Export

```bash
MYSQL_URL='mysql://UTILISATEUR:MOTDEPASSE@HOTE:3306/elite_soccer' \
  node scripts/migration/mysql-to-postgres.mjs export ./migration-out
```

Le script produit :
- `import.sql` : les inserts, dans une seule transaction. Les identifiants sont conservés
  et les compteurs d'identifiants recalés à la fin.
- `report.json` : les nombres de lignes et sommes de contrôle, ainsi que les lignes que
  PostgreSQL refuserait (téléphone non conforme, heure non pleine…). Ces lignes sont
  signalées, jamais corrigées en silence ; dans ce cas le script s'arrête avec le code 2.

Migré : clients, abonnements, créneaux d'abonnement, réservations (statuts, origine, notes,
qui a annulé, empreintes des clés d'annulation) et horaires. Les clés d'annulation des
clients restent valides : seule leur empreinte SHA-256 est stockée, et le calcul est identique.

Non migré :
- les tentatives de connexion (données temporaires) ;
- les **comptes admin** (voir plus bas).

`migration-out/` contient des données personnelles : ne le versionnez pas et supprimez-le
après l'import.

## 3. Import (après accord), sur une base Supabase neuve

1. Exécuter les deux fichiers de `supabase/migrations/` (si ce n'est pas déjà fait).
2. *SQL Editor* : coller le contenu de `import.sql` et l'exécuter (ou `psql -f import.sql`).
3. Contrôle automatique :
   ```bash
   PG_URL='postgresql://…(Session pooler)…' node scripts/migration/mysql-to-postgres.mjs verify ./migration-out
   ```
   Il compare les nombres de lignes, les réservations confirmées, les clés d'annulation,
   la somme des prix et les relations client ↔ réservation.

## Comptes admin

Les mots de passe PHP sont des empreintes bcrypt (`$2y$`). J'ai vérifié que Supabase Auth les
accepte (API admin, champ `password_hash`). Le mot de passe actuel est cependant faible.
Je recommande donc de **créer un nouveau compte** (e-mail + mot de passe fort) comme décrit
dans `DEPLOIEMENT_GRATUIT.md`, plutôt que de reprendre l'ancien.

## Retour arrière

- L'ancienne version PHP est intacte dans `legacy-php/` et sur la branche `main` ;
  sa base MySQL n'est pas modifiée par la migration.
- Pour revenir à l'ancien site : remettre l'hébergement PHP d'origine, qui reste fonctionnel.
- Si des réservations ont été prises sur la nouvelle version entre-temps, exportez-les
  (admin › Réservations › Exporter CSV) et ressaisissez-les dans l'ancien admin.
- Base Supabase : restaurer la dernière sauvegarde chiffrée (voir `DEPLOIEMENT_GRATUIT.md` § 5).

## Essai réalisé (base d'aperçu locale, aucune donnée réelle)

Le script a été essayé sur la base d'aperçu locale. Elle ne contient que des essais
faits pendant le développement, aucune vraie donnée client :
- sauvegarde, puis restauration dans une base temporaire : nombres identiques sur les 6 tables ;
- export : 2 clients, 2 abonnements, 4 créneaux, 10 réservations, 7 horaires, 0 problème ;
- import dans un PostgreSQL vierge puis `verify` : « Vérification OK » ;
  le prochain identifiant de réservation suit bien le dernier importé.
