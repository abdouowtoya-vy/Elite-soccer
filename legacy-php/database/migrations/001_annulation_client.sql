-- ELITE SOCCER — Migration 001 : annulation en ligne par le client.
-- À exécuter une seule fois sur une base créée avant cette fonctionnalité :
--   mysql -u USER -p elite_soccer < database/migrations/001_annulation_client.sql

ALTER TABLE reservations
    ADD COLUMN cancel_token_hash CHAR(64) NULL COMMENT 'SHA-256 de la clé gardée dans le navigateur du client' AFTER whatsapp_status,
    ADD COLUMN cancelled_by ENUM('admin','client') NULL AFTER cancel_token_hash;

ALTER TABLE login_attempts
    ADD COLUMN kind VARCHAR(10) NOT NULL DEFAULT 'login' AFTER id,
    DROP INDEX idx_login_attempts_ip_time,
    ADD KEY idx_login_attempts_kind_ip_time (kind, ip, attempted_at);
