-- ELITE SOCCER — Migration 002 : abonnements mensuels.
-- À exécuter une seule fois sur une base créée avant cette fonctionnalité :
--   mysql -u USER -p elite_soccer < database/migrations/002_abonnements.sql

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

ALTER TABLE reservations
    ADD COLUMN subscription_id INT UNSIGNED NULL COMMENT 'Abonnement qui a créé cette réservation' AFTER customer_id,
    MODIFY source ENUM('online','admin','subscription') NOT NULL DEFAULT 'online',
    ADD KEY idx_reservations_subscription (subscription_id),
    ADD CONSTRAINT fk_reservations_subscription
        FOREIGN KEY (subscription_id) REFERENCES subscriptions (id)
        ON UPDATE CASCADE ON DELETE SET NULL;
