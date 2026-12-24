# ELITE SOCCER

Site web du complexe sportif ELITE SOCCER à Nouakchott : présentation des installations,
réservation en ligne du terrain, notifications WhatsApp et espace administrateur.

Conception détaillée (cahier des charges, architecture, base de données, fonctionnement) :
[docs/CAHIER_DES_CHARGES.md](docs/CAHIER_DES_CHARGES.md)

## Prérequis

- PHP 8.1 ou plus récent, avec `pdo_mysql` (`curl` recommandé pour WhatsApp)
- MySQL 5.7+ / 8.x ou MariaDB 10.3+
- Apache ou Nginx, avec HTTPS (obligatoire en production)

## Installation

```bash
# 1. Base de données
mysql -u root -p -e "CREATE DATABASE elite_soccer CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'elite_soccer'@'localhost' IDENTIFIED BY 'un-mot-de-passe-fort';
  GRANT SELECT, INSERT, UPDATE, DELETE ON elite_soccer.* TO 'elite_soccer'@'localhost';"
mysql -u root -p elite_soccer < database/schema.sql
#    (base créée avec une version précédente : appliquer aussi database/migrations/*.sql)

# 2. Configuration
cp config/config.example.php config/config.php
#    puis renseigner : base de données, coordonnées, lien Google Maps, WhatsApp

# 3. Compte administrateur
php bin/create_admin.php proprietaire
```

4. **Racine web** : faire pointer le domaine sur le dossier `public/`.
   Si l'hébergeur ne le permet pas, envoyer tout le projet : le fichier `.htaccess` à la racine
   redirige vers `public/` et bloque `config/`, `src/`, `database/`…
5. **Photos** : déposer `terrain.jpg`, `cafe.jpg`, `cabines.jpg`, `toilettes.jpg` dans
   `public/assets/img/` (une photo par installation, format paysage).
6. **Google Maps** : sur Google Maps, rechercher le complexe › Partager › Intégrer une carte,
   copier l'adresse du `src` dans `contact.map_embed`.
7. **WhatsApp** : suivre la section « Mise en place côté Meta » du cahier des charges, puis
   passer `whatsapp.enabled` à `true`.

Test en local : `cd public && php -S localhost:8000` puis ouvrir http://localhost:8000
(admin : http://localhost:8000/admin/).

## Utilisation

| Adresse | Rôle |
|---|---|
| `/` | Site public : accueil, installations, réservation, contact |
| `/admin/` | Tableau de bord du propriétaire |

Dans l'admin : **Tableau de bord** (planning du jour, cliquer un créneau libre pour l'ajouter,
un créneau occupé pour le modifier), **Réservations** (liste, filtres, annulation),
**Clients**, **Horaires**.

## Sécurité

- `config/config.php` contient les secrets : ne jamais le publier ni le versionner.
- Activer la redirection HTTPS dans `public/.htaccess` une fois le certificat installé.
- Sauvegarder la base régulièrement (`mysqldump elite_soccer > sauvegarde.sql`).
