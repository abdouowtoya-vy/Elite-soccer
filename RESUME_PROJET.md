# ELITE SOCCER — Résumé du projet

Site web du complexe sportif **ELITE SOCCER** à **Nouakchott (Mauritanie)** :
terrain de football, café, cabines de change et toilettes avec douches.

Le site présente le complexe, permet de **réserver une heure de terrain en ligne**,
de demander un **abonnement mensuel**, et donne au responsable un **espace
administrateur** pour tout gérer. Il est disponible en **français et en arabe**
et peut s'**installer comme une application** sur téléphone.

- Code source : https://github.com/abdouowtoya-vy/Elite-soccer
- Cahier des charges détaillé : [`docs/CAHIER_DES_CHARGES.md`](docs/CAHIER_DES_CHARGES.md)
- Guide d'installation : [`README.md`](README.md)

---

## 1. Le site public

| Section | Contenu |
|---|---|
| **Accueil** | Grand titre ELITE SOCCER, boutons *Découvrir nos installations*, *Réserver maintenant*, *Nous contacter*, *Nous trouver*. |
| **Découvrez nos installations** | Carrousel des 4 installations, une photo et une description chacune, défilement automatique toutes les 5 s (pause au survol / au toucher). |
| **Réservation** | Choix de la date, créneaux libres / réservés, nom + téléphone, confirmation. |
| **Abonnement mensuel** | Heures par semaine, date de début, créneaux de la semaine, demande + paiement. |
| **Contact & localisation** | Téléphone / WhatsApp, adresse, carte Google Maps et bouton itinéraire. |

### Les installations
- **Terrain de football** : gazon synthétique, éclairé le soir, matchs à **6 contre 6** (5 joueurs + 1 gardien).
- **Café** : thé, café, et diffusion des matchs des **5 grands championnats européens**.
- **Cabines de change** : casiers pour se changer avant et après le match.
- **Toilettes** : propres, avec **douches**.

### Réservation à l'heure
- Créneaux d'**une heure**, de **18:00 à 03:00** tous les jours (modifiable dans l'admin).
  Les créneaux après minuit appartiennent à la soirée où ils commencent.
- Réservation jusqu'à **30 jours** à l'avance.
- **Téléphones mauritaniens uniquement** (8 chiffres commençant par 2, 3 ou 4, avec ou sans +222).
- **Impossible de réserver deux fois le même créneau**, même si deux personnes cliquent
  au même moment (garanti par la base de données).
- Les créneaux se mettent à jour **automatiquement toutes les 30 secondes**.

### Annulation par le client
- Le navigateur du client garde une **clé secrète** de sa réservation : seul celui qui a réservé
  voit le panneau **« Vos réservations »** et le bouton **Annuler**.
- Annulation possible jusqu'à **2 heures avant** le match. Le responsable est prévenu.

### Abonnement mensuel
1. Le client choisit ses **heures par semaine** (2 h minimum, sans maximum fixe autre que les
   heures d'ouverture). Prix : **40 000 MRU par heure hebdomadaire et par mois**
   (2 h = 80 000 MRU, 3 h = 120 000 MRU…).
2. Il choisit une **date de début** et coche ses **créneaux de la semaine** dans une grille ;
   seuls les créneaux libres **les 4 semaines** sont proposés.
3. Il envoie sa demande, **paie**, puis envoie la **capture du paiement sur WhatsApp**
   (message déjà rempli avec le numéro d'abonnement, les créneaux et le prix).
4. Le responsable **valide** dans l'admin : les réservations des **4 semaines** sont créées d'un coup.

### Français / arabe
- Bouton **العربية / Français** dans le menu ; la langue est retenue.
- En arabe, la page s'affiche **de droite à gauche** avec une police adaptée.
- L'espace admin reste en français.

### Application installable (PWA)
- Sur téléphone, un bandeau propose **« Installer l'application ELITE SOCCER »**.
  - **Android** : bouton *Installer* → l'icône apparaît sur l'écran d'accueil.
  - **iPhone** : le bandeau explique *Partager → Sur l'écran d'accueil*.
- L'application s'ouvre en plein écran, avec l'icône du ballon ELITE SOCCER.
- Sans Internet, une page « hors ligne » s'affiche (les créneaux ont besoin d'Internet).
- Fonctionne uniquement quand le site est en ligne en **HTTPS** (ou en local sur `localhost`).

---

## 2. L'espace administrateur (`/admin/`)

Accès protégé par identifiant et mot de passe.

| Page | Rôle |
|---|---|
| **Tableau de bord** | Chiffres du jour, planning de la journée (libre / réservé), réservations du jour. |
| **Réservations** | Liste complète, filtres (dates, statut, nom ou téléphone), ajouter / modifier / annuler. |
| **Abonnements** | Demandes en attente (pastille rouge dans le menu), **Valider (paiement reçu)**, **Refuser**, **Arrêter** un abonnement. |
| **Clients** | Liste des clients, téléphone (lien WhatsApp), nombre de réservations. |
| **Horaires** | Ouverture / fermeture de chaque jour, jour fermé. |

L'admin a le même style que le site (vert et jaune) et s'adapte au téléphone.

---

## 3. Notifications WhatsApp au responsable

Le responsable (**+222 32 43 94 69**) reçoit un WhatsApp pour :
- chaque **nouvelle réservation** (nom, téléphone, date, heure) ;
- chaque **annulation** faite par un client ;
- chaque **demande d'abonnement**.

Envoi par l'**API officielle WhatsApp Business Cloud (Meta)**.
➡️ **Pas encore actif** : il faut le *Phone number ID* et le jeton d'accès Meta,
puis créer les modèles de messages `nouvelle_reservation`, `annulation_reservation`
et `demande_abonnement`.

---

## 4. Technique

| Élément | Choix |
|---|---|
| Serveur | **PHP 8** sans framework |
| Base de données | **MySQL / MariaDB** |
| Pages | **HTML5 + CSS3** (responsive, animations légères) |
| Interactions | **JavaScript** sans bibliothèque |
| Services externes | WhatsApp Business Cloud API, Google Maps |

### Sécurité
- Requêtes SQL préparées, protection **CSRF** sur tous les formulaires.
- Mots de passe admin chiffrés (bcrypt), **blocage après 5 essais** ratés.
- En-têtes de sécurité (CSP, anti-iframe…), champ piège anti-robots.
- Les secrets (base de données, jeton WhatsApp) sont dans `config/config.php`,
  **jamais envoyé sur GitHub**.

### Organisation des fichiers
```
elite-soccer/
├── config/            réglages (config.example.php = modèle sans secret)
├── database/          schema.sql + migrations/ (mises à jour de la base)
├── docs/              cahier des charges
├── bin/               apercu.sh (aperçu local), create_admin.php
├── src/               logique : réservations, abonnements, WhatsApp, traductions (lang/fr.php, lang/ar.php)
└── public/            ce que voit le visiteur
    ├── index.php      la page du site
    ├── api/           créneaux, réservation, annulation, abonnement
    ├── admin/         espace administrateur
    ├── assets/        CSS, JavaScript, photos, icônes de l'application
    ├── manifest.webmanifest, sw.js, offline.html   (application installable)
```

### Réglages utiles (`config/config.php`)
- `app.days_ahead` : jours réservables à l'avance (30).
- `app.cancel_hours_before` : délai d'annulation client (2 h).
- `subscription.price` / `hours_per_week` : 80 000 MRU pour 2 h.
- `contact.*` : téléphone, WhatsApp, adresse, carte.
- `whatsapp.*` : activation et identifiants Meta.

---

## 5. Voir le site sur l'ordinateur

```bash
bash ~/Projects/elite-soccer/bin/apercu.sh
```
Puis ouvrir **http://localhost:8000** (site) et **http://localhost:8000/admin/** (admin).
Les identifiants admin de l'aperçu sont dans `~/Projects/elite-soccer-apercu/admin.txt`.
Arrêt : **Ctrl + C** dans le terminal.

---

## 6. Ce qu'il reste à faire

- [ ] **Adresse exacte** du complexe (français et arabe) à la place de l'adresse provisoire.
- [ ] **Moyens de paiement** à afficher pour l'abonnement (ex. Bankily, Masrvi + numéro).
- [ ] **Activer WhatsApp** : identifiants Meta, modèles de messages, jeton permanent.
- [ ] **Mettre le site en ligne** chez un hébergeur **PHP + MySQL** avec **HTTPS**
      (nécessaire aussi pour l'application installable), puis créer un nouveau mot de passe admin.
- [ ] Faire relire les **textes arabes** par une personne arabophone.
