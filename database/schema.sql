-- =====================================================================
-- ELITE SOCCER — Schéma de base de données
-- Compatible MySQL 5.7+ / 8.x et MariaDB 10.3+
-- Usage : mysql -u USER -p NOM_BASE < database/schema.sql
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+00:00';

-- ---------------------------------------------------------------------
-- Clients : un client est identifié par son numéro de téléphone.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name        VARCHAR(80)  NOT NULL,
    phone       VARCHAR(20)  NOT NULL COMMENT 'Format international sans + (ex. 22222334455)',
    created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_customers_phone (phone)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Abonnements mensuels : le client choisit ses créneaux hebdomadaires,
-- le responsable valide (après paiement) et le site réserve 4 semaines.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subscriptions (
    id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_id     INT UNSIGNED NOT NULL,
    hours_per_week  TINYINT UNSIGNED NOT NULL,
    price           INT UNSIGNED NOT NULL COMMENT 'Prix du mois en MRU, calculé par le serveur',
    start_date      DATE NOT NULL,
    weeks           TINYINT UNSIGNED NOT NULL DEFAULT 4,
    status          ENUM('pending','active','rejected','cancelled') NOT NULL DEFAULT 'pending',
    whatsapp_status ENUM('pending','sent','failed','disabled','none') NOT NULL DEFAULT 'none',
    created_at      DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    validated_at    DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_subscriptions_status (status, start_date),
    CONSTRAINT fk_subscriptions_customer
        FOREIGN KEY (customer_id) REFERENCES customers (id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Créneaux hebdomadaires d'un abonnement (ex. lundi 20:00, jeudi 20:00).
-- weekday = jour de la journée d'ouverture (0 = dimanche … 6 = samedi).
CREATE TABLE IF NOT EXISTS subscription_slots (
    id               INT UNSIGNED NOT NULL AUTO_INCREMENT,
    subscription_id  INT UNSIGNED NOT NULL,
    weekday          TINYINT UNSIGNED NOT NULL,
    start_time       TIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_subscription_slot (subscription_id, weekday, start_time),
    CONSTRAINT fk_subscription_slots_subscription
        FOREIGN KEY (subscription_id) REFERENCES subscriptions (id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Réservations : une ligne = une heure de terrain.
-- reservation_date = journée d'ouverture (un créneau de 01:00 après une
-- ouverture à 16:00 appartient à la journée de la veille).
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reservations (
    id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
    customer_id       INT UNSIGNED NOT NULL,
    subscription_id   INT UNSIGNED NULL COMMENT 'Abonnement qui a créé cette réservation',
    reservation_date  DATE         NOT NULL,
    start_time        TIME         NOT NULL,
    status            ENUM('confirmed','cancelled') NOT NULL DEFAULT 'confirmed',
    source            ENUM('online','admin','subscription') NOT NULL DEFAULT 'online',
    notes             VARCHAR(255) NULL,
    whatsapp_status   ENUM('pending','sent','failed','disabled','none') NOT NULL DEFAULT 'none',
    cancel_token_hash CHAR(64)     NULL COMMENT 'SHA-256 de la clé gardée dans le navigateur du client',
    cancelled_by      ENUM('admin','client') NULL,
    created_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at        DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    -- 1 si confirmée, NULL si annulée. Les NULL ne sont pas comparés par
    -- l'index UNIQUE : une annulation libère donc le créneau.
    slot_lock TINYINT GENERATED ALWAYS AS (IF(status = 'confirmed', 1, NULL)) STORED,

    PRIMARY KEY (id),
    UNIQUE KEY uq_reservations_slot (reservation_date, start_time, slot_lock),
    KEY idx_reservations_customer (customer_id),
    KEY idx_reservations_status_date (status, reservation_date),
    KEY idx_reservations_subscription (subscription_id),
    CONSTRAINT fk_reservations_customer
        FOREIGN KEY (customer_id) REFERENCES customers (id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_reservations_subscription
        FOREIGN KEY (subscription_id) REFERENCES subscriptions (id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Horaires d'ouverture hebdomadaires (0 = dimanche … 6 = samedi).
-- close_time <= open_time signifie fermeture après minuit.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS opening_hours (
    weekday     TINYINT UNSIGNED NOT NULL,
    is_open     TINYINT(1) NOT NULL DEFAULT 1,
    open_time   TIME NOT NULL,
    close_time  TIME NOT NULL,
    PRIMARY KEY (weekday),
    CONSTRAINT chk_weekday CHECK (weekday BETWEEN 0 AND 6)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO opening_hours (weekday, is_open, open_time, close_time) VALUES
    (0, 1, '18:00:00', '03:00:00'),
    (1, 1, '18:00:00', '03:00:00'),
    (2, 1, '18:00:00', '03:00:00'),
    (3, 1, '18:00:00', '03:00:00'),
    (4, 1, '18:00:00', '03:00:00'),
    (5, 1, '18:00:00', '03:00:00'),
    (6, 1, '18:00:00', '03:00:00');

-- ---------------------------------------------------------------------
-- Administrateurs (créer un compte avec : php bin/create_admin.php)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS admins (
    id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
    username       VARCHAR(50)  NOT NULL,
    password_hash  VARCHAR(255) NOT NULL,
    last_login_at  DATETIME     NULL,
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_admins_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Tentatives échouées (connexion admin, annulation client) : limitation anti-bourrage.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS login_attempts (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    kind          VARCHAR(10)  NOT NULL DEFAULT 'login' ,
    ip            VARCHAR(45)  NOT NULL,
    attempted_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_login_attempts_kind_ip_time (kind, ip, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
