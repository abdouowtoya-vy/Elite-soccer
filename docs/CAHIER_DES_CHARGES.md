# ELITE SOCCER — Dossier de conception

Complexe sportif · Nouakchott, Mauritanie

---

## 1. Analyse du projet

**Contexte.** ELITE SOCCER est un complexe privé comprenant un terrain de football, un café, des
cabines de change (vestiaires) et des toilettes. Aujourd'hui, les réservations se font par téléphone,
avec un risque de doubles réservations et sans vue d'ensemble pour le propriétaire.

**Acteurs.**

| Acteur | Besoin |
|---|---|
| Visiteur | Découvrir le complexe, trouver l'adresse, contacter le responsable. |
| Client | Réserver une heure de jeu sans appeler, voir immédiatement ce qui est libre. |
| Propriétaire (admin) | Être prévenu à chaque réservation (WhatsApp), gérer le planning, les horaires et les clients. |

**Contraintes.**
- Usage majoritairement **mobile** (smartphones, connexions parfois lentes) → pages légères, peu de JS, pas de framework.
- Hébergement mutualisé courant → **PHP 8 + MySQL/MariaDB**, sans dépendance Composer.
- Fuseau horaire : `Africa/Nouakchott` (UTC+0, pas d'heure d'été).
- Les matchs se jouent souvent tard : les horaires d'ouverture doivent pouvoir **dépasser minuit** (ex. 16:00 → 02:00).
- Numéros mauritaniens : 8 chiffres (indicatif +222), saisis de façons variées (`22 33 44 55`, `+222…`, `00222…`).

**Hors périmètre (volontairement non développé).** Paiement en ligne, comptes clients,
galerie photo, blog, multilingue, formulaire de contact (remplacé par appel/WhatsApp direct).

---

## 2. Cahier des charges

### 2.1 Exigences fonctionnelles — site public

| Réf. | Exigence |
|---|---|
| F1 | Page d'accueil avec le nom **ELITE SOCCER** très visible et les boutons : *Découvrir nos installations*, *Réserver maintenant*, *Nous contacter*, *Nous trouver*. |
| F2 | Section « **Découvrez nos installations** » : 4 cartes (Terrain, Café, Cabines de change, Toilettes), **une seule photo** + une description chacune. Pas de galerie. |
| F3 | Réservation : choix d'une date (aujourd'hui → J+30). |
| F4 | Affichage de tous les créneaux d'une heure de la journée : **libres** (cliquables), **réservés** (barrés, non cliquables), **passés** (grisés). |
| F5 | Sélection d'un créneau libre, saisie du **nom** et du **téléphone/WhatsApp**, confirmation. |
| F6 | Impossible de réserver un créneau déjà pris, même si deux clients valident à la même seconde (garantie au niveau base de données). |
| F7 | Les disponibilités se rafraîchissent automatiquement : après chaque réservation et toutes les 30 s tant que la section est affichée. |
| F8 | Écran de confirmation récapitulant date, heure et nom. |
| F9 | Section Contact & localisation : téléphone, lien WhatsApp, adresse, carte **Google Maps** intégrée, bouton itinéraire. |

### 2.2 Notifications

| Réf. | Exigence |
|---|---|
| N1 | Après chaque réservation **en ligne** confirmée, envoi automatique d'un message WhatsApp au responsable via **WhatsApp Business Cloud API**. |
| N2 | Contenu : nom du client, téléphone, date, heure. |
| N3 | Un échec d'envoi ne doit **jamais** annuler la réservation ; le statut d'envoi (envoyé / échec) est visible dans l'espace admin. |

### 2.3 Espace administrateur

| Réf. | Exigence |
|---|---|
| A1 | Accès protégé par identifiant + mot de passe (hash bcrypt), protection contre le bourrage de mots de passe. |
| A2 | Tableau de bord : réservations du jour, nombre de créneaux libres/occupés, planning visuel d'une date au choix. |
| A3 | Liste de toutes les réservations avec filtres (dates, statut, recherche nom/téléphone) et pagination. |
| A4 | Ajouter, modifier, annuler une réservation (avec les mêmes contrôles anti-doublon). |
| A5 | Gérer les horaires d'ouverture par jour de la semaine (ouvert/fermé, heure d'ouverture, heure de fermeture). |
| A6 | Liste des clients : nom, téléphone (lien WhatsApp), nombre de réservations, dernière venue. |

### 2.4 Exigences non fonctionnelles

- **Responsive** : mobile d'abord, testé de 320 px à 1920 px.
- **Performance** : aucune librairie JS/CSS externe hormis Google Fonts et l'iframe Google Maps ; images en `loading="lazy"`.
- **Sécurité** : requêtes préparées PDO, échappement HTML systématique, jetons CSRF, cookies de session `HttpOnly` + `SameSite`, en-têtes de sécurité, secrets hors du dossier public.
- **Accessibilité** : contrastes suffisants, navigation clavier, `aria-live` sur les messages, respect de `prefers-reduced-motion`.
- **Maintenabilité** : code commenté, configuration centralisée dans un seul fichier.

---

## 3. Architecture

```
            Navigateur (mobile / PC)
                    │  HTTPS
                    ▼
     ┌──────────── public/ (racine web) ────────────┐
     │ index.php        page publique (une page)    │
     │ api/slots.php    GET  créneaux d'une date    │──┐
     │ api/book.php     POST créer une réservation  │  │
     │ admin/*.php      espace administrateur       │  │
     └──────────────────────────────────────────────┘  │
                    │ require                          │
                    ▼                                  │
     ┌──────────── src/ (non accessible) ───────────┐  │
     │ bootstrap.php   config, session, en-têtes    │  │
     │ db.php          connexion PDO                │  │
     │ helpers.php     échappement, CSRF, téléphone │  │
     │ auth.php        connexion admin              │  │
     │ Booking.php     règles métier des créneaux   │◄─┘
     │ WhatsApp.php    client Cloud API             │──► graph.facebook.com
     └──────────────────────────────────────────────┘
                    │ PDO
                    ▼
               MySQL / MariaDB
```

Choix : **PHP sans framework**, pages serveur pour l'admin (simples et robustes), et deux petits
points d'API JSON pour l'expérience de réservation fluide côté public. Toute la logique des créneaux
est centralisée dans `src/Booking.php`, utilisée à la fois par l'API publique et par l'admin.

---

## 4. Base de données MySQL

Fichier : `database/schema.sql`.

```
customers (1) ────< (N) reservations
opening_hours        (7 lignes, une par jour)
admins
login_attempts       (anti-bourrage)
```

| Table | Colonnes principales | Rôle |
|---|---|---|
| `customers` | `id`, `name`, `phone` **UNIQUE**, `created_at` | Un client = un numéro de téléphone. |
| `reservations` | `id`, `customer_id`, `reservation_date`, `start_time`, `status` (confirmed/cancelled), `source` (online/admin), `notes`, `whatsapp_status`, `created_at`, `updated_at`, `slot_lock` (colonne générée) | Une ligne par heure réservée. |
| `opening_hours` | `weekday` (0=dimanche…6=samedi) PK, `is_open`, `open_time`, `close_time` | Horaires hebdomadaires. `close_time ≤ open_time` signifie « fermeture après minuit ». |
| `admins` | `id`, `username` UNIQUE, `password_hash`, `last_login_at` | Comptes administrateurs. |
| `login_attempts` | `id`, `ip`, `attempted_at` | Limitation des tentatives de connexion. |

**Anti-doublon garanti par la base.** `slot_lock` vaut `1` si la réservation est confirmée et
`NULL` si elle est annulée. Un index **UNIQUE (`reservation_date`, `start_time`, `slot_lock`)**
interdit deux réservations confirmées sur le même créneau, tandis que les annulations (NULL)
ne bloquent pas le créneau. Même si deux requêtes arrivent simultanément, une seule insertion
réussit ; l'autre reçoit une erreur de doublon que l'application traduit en « créneau déjà réservé ».

**Créneaux après minuit.** Une réservation est rattachée à la *journée d'ouverture*. Pour une
journée du vendredi 16:00 → 02:00, le créneau 01:00 est enregistré avec la date du vendredi et
affiché « 01:00 (nuit) ».

---

## 5. Organisation des fichiers

```
elite-soccer/
├── README.md                    Installation et mise en ligne
├── docs/CAHIER_DES_CHARGES.md   Ce document
├── config/
│   └── config.example.php       Modèle de configuration (copier en config.php)
├── database/
│   └── schema.sql               Tables + horaires par défaut
├── bin/
│   └── create_admin.php         Création d'un compte admin (ligne de commande)
├── src/                         Code serveur, jamais servi directement
│   ├── bootstrap.php
│   ├── db.php
│   ├── helpers.php
│   ├── auth.php
│   ├── Booking.php
│   ├── WhatsApp.php
│   └── views/admin_header.php, admin_footer.php
└── public/                      ← racine du site (DocumentRoot)
    ├── index.php
    ├── .htaccess
    ├── api/slots.php, book.php
    ├── admin/index.php, login.php, logout.php, reservations.php,
    │        reservation_form.php, hours.php, clients.php
    └── assets/
        ├── css/style.css, admin.css
        ├── js/main.js, admin.js
        └── img/  (terrain.jpg, cafe.jpg, cabines.jpg, toilettes.jpg + images de secours .svg)
```

---

## 6. Fonctionnement du système de réservation

1. Le client choisit une date. `main.js` appelle `GET /api/slots.php?date=AAAA-MM-JJ`.
2. `Booking::slotsForDate()` lit les horaires du jour, génère les créneaux d'une heure, puis
   marque chacun : `free`, `booked` (réservation confirmée existante) ou `past` (heure passée).
3. Le navigateur affiche la grille ; seuls les créneaux `free` sont cliquables.
4. Le client choisit un créneau, saisit nom + téléphone et confirme →
   `POST /api/book.php` (JSON + jeton CSRF + champ piège anti-robot).
5. Le serveur **revalide tout** : format de date, date dans la fenêtre autorisée, créneau
   existant dans les horaires et non passé, nom (2–80 caractères), téléphone normalisé
   (`22334455` → `22222334455`).
6. Dans une transaction : création/mise à jour du client, puis insertion de la réservation.
   L'index UNIQUE tranche les cas de concurrence → réponse `409` si le créneau vient d'être pris.
7. Réponse `201` au client avec le récapitulatif ; la grille est rechargée immédiatement.
   La grille se rafraîchit aussi toutes les 30 s et lorsque l'onglet redevient visible.

## 7. Fonctionnement des notifications WhatsApp

- API utilisée : **WhatsApp Business Cloud API** (Meta),
  `POST https://graph.facebook.com/{version}/{PHONE_NUMBER_ID}/messages` avec un jeton d'accès.
- Règle Meta : un message *initié par l'entreprise* hors fenêtre de 24 h doit utiliser un
  **modèle (template) approuvé**. Le mode par défaut est donc `template`, avec un modèle à
  4 variables :

  > Nouvelle réservation ELITE SOCCER ⚽
  > Client : {{1}}
  > Téléphone : {{2}}
  > Date : {{3}}
  > Heure : {{4}}

- Le mode `text` (message libre) est disponible pour les tests ; il ne fonctionne que si le
  responsable a écrit au numéro professionnel dans les dernières 24 h.
- Ordre d'exécution : la réservation est d'abord enregistrée et la réponse envoyée au client
  (`fastcgi_finish_request()` lorsque disponible), **puis** la notification part. Le client
  n'attend jamais l'API de Meta.
- Le résultat est enregistré dans `reservations.whatsapp_status` (`sent` / `failed` /
  `disabled`) et l'erreur éventuelle dans le journal PHP. L'admin voit l'icône d'état
  dans la liste des réservations.

### Mise en place côté Meta (une seule fois)

1. Créer une application sur developers.facebook.com → produit **WhatsApp**.
2. Ajouter et vérifier le numéro professionnel → noter le **Phone Number ID**.
3. Créer un **utilisateur système** dans Meta Business Suite et générer un **jeton permanent**
   avec la permission `whatsapp_business_messaging`.
4. Créer le modèle `nouvelle_reservation` (catégorie *Utility*, langue *Français*) avec le
   texte ci-dessus, attendre son approbation.
5. Renseigner ces valeurs dans `config/config.php` et passer `enabled` à `true`.

## 8. Annulation par le client (ajout)

Pas de code à retenir : l'annulation se fait **depuis l'appareil qui a réservé**.

1. À la réservation, le serveur crée une clé secrète aléatoire (256 bits). Elle est renvoyée au
   navigateur, qui la garde (`localStorage`) sans l'afficher. La base ne stocke que son empreinte SHA-256.
2. À chaque visite, si le navigateur possède des clés, il appelle `POST /api/my_reservations.php`.
   Les réservations à venir s'affichent dans l'encadré « Vos réservations », avec un bouton **Annuler**.
   Un visiteur qui n'a jamais réservé n'a aucune clé : l'encadré n'apparaît pas.
3. `POST /api/cancel.php` (id + clé) vérifie la clé, puis que le match commence dans plus de
   `app.cancel_hours_before` heures (2 h par défaut). Sinon, le client doit appeler.
4. La réservation passe en `cancelled` avec `cancelled_by = 'client'` : le créneau redevient libre.
5. Le responsable reçoit un WhatsApp « Réservation ANNULÉE par le client »
   (en mode Meta : modèle `annulation_reservation`, mêmes 4 variables que `nouvelle_reservation`).

Limite : si le client change de téléphone ou efface les données du navigateur, il ne voit plus
sa réservation et doit appeler. L'admin peut toujours annuler.
Base existante : appliquer `database/migrations/001_annulation_client.sql`.

## 9. Version arabe (ajout)

- Le site public existe en **français** et en **arabe** (bouton « العربية / Français » dans le menu).
  Le choix est mémorisé (cookie `lang`, 1 an). À la première visite, un navigateur réglé en arabe
  affiche directement la version arabe.
- En arabe, la page passe en écriture de droite à gauche (`dir="rtl"`) avec la police Cairo ;
  le carrousel, les flèches et la mise en page s'inversent.
- Tous les textes sont dans `src/lang/fr.php` et `src/lang/ar.php`, y compris les messages
  d'erreur du serveur et ceux de `main.js`. Pour modifier un texte, éditer ces fichiers.
- L'adresse arabe se règle dans `contact.address_ar` (configuration).
- L'espace administrateur et les notifications WhatsApp du responsable restent en français.

## 10. Abonnement mensuel (ajout)

**Côté client (section Réservation)**
1. Il choisit ses **heures par semaine** (− / +) : 2 h minimum, sans maximum fixe autre que les
   heures d'ouverture de la semaine. Prix = heures × (prix de base ÷ heures de base) ;
   avec 80 000 MRU pour 2 h, chaque heure hebdomadaire coûte 40 000 MRU par mois.
2. Il choisit une **date de début**, puis coche ses **créneaux de la semaine** dans une grille
   jours × heures. Seuls les créneaux libres **les 4 semaines** sont cochables
   (`GET /api/subscription_slots.php`).
3. Il saisit nom + téléphone et envoie (`POST /api/subscribe.php`) : la demande est enregistrée
   « en attente » et le responsable reçoit un WhatsApp (modèle Meta `demande_abonnement`,
   5 variables : nom, téléphone, formule, début, créneaux).

**Côté responsable (admin › Abonnements, pastille rouge = demandes en attente)**
- **Valider (paiement reçu)** : toutes les réservations des 4 semaines sont créées en une seule
  transaction (`source = subscription`). Si un seul créneau a été pris entre-temps, rien n'est
  créé et la liste des dates en conflit s'affiche.
- **Refuser** : la demande est close, rien n'est réservé.
- **Arrêter** un abonnement actif : ses réservations à venir sont annulées.

Tables : `subscriptions`, `subscription_slots` ; `reservations.subscription_id`.
Base existante : appliquer `database/migrations/002_abonnements.sql`.
Réglages : `subscription.price`, `hours_per_week`, `max_hours_per_week` (null = automatique).
