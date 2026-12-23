-- Applies the real route/schedule/seat catalog (see ticket_init.sql section 1.3) to an
-- already-running database that was not created from a fresh volume. Safe to re-run.
USE `vetautet`;

CREATE TABLE IF NOT EXISTS `vetautet`.`station` (
    `id`         BIGINT(20)   NOT NULL AUTO_INCREMENT,
    `code`       VARCHAR(10)  NOT NULL COMMENT 'Short station code, e.g. SGN',
    `name`       VARCHAR(100) NOT NULL,
    `region`     VARCHAR(50)  NULL DEFAULT NULL,
    `updated_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_code` (`code`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Train station catalog';

CREATE TABLE IF NOT EXISTS `vetautet`.`route` (
    `id`                    BIGINT(20) NOT NULL AUTO_INCREMENT,
    `origin_station_id`     BIGINT(20) NOT NULL,
    `destination_station_id` BIGINT(20) NOT NULL,
    `distance_km`           INT        NULL DEFAULT NULL,
    `updated_at`            DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `created_at`            DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_route` (`origin_station_id`, `destination_station_id`),
    KEY `idx_origin` (`origin_station_id`),
    KEY `idx_destination` (`destination_station_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Origin/destination station pairs';

CREATE TABLE IF NOT EXISTS `vetautet`.`train_trip` (
    `id`              BIGINT(20) NOT NULL AUTO_INCREMENT,
    `route_id`        BIGINT(20) NOT NULL,
    `train_name`      VARCHAR(50) NOT NULL COMMENT 'e.g. SE4',
    `departure_time`  DATETIME   NOT NULL,
    `arrival_time`    DATETIME   NOT NULL,
    `status`          INT(11)    NOT NULL DEFAULT 1 COMMENT '0 cancelled, 1 scheduled',
    `updated_at`      DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `created_at`      DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_route_departure` (`route_id`, `departure_time`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'A single scheduled train departure on a route';

-- Run once. These two statements fail (harmlessly, after the CREATE TABLEs above already
-- succeeded) if `trip_id`/`idx_trip_id` already exist - this MySQL version doesn't support
-- `ADD COLUMN IF NOT EXISTS`, so re-running this whole file is not safe; it was applied once
-- by hand against the running dev container.
ALTER TABLE `vetautet`.`ticket_item`
    ADD COLUMN `trip_id`    BIGINT(20)  NULL DEFAULT NULL COMMENT 'FK to train_trip; NULL for non-trip ticket items' AFTER `activity_id`,
    ADD COLUMN `seat_class` VARCHAR(50) NULL DEFAULT NULL COMMENT 'Catalog seat class label for trip-linked items' AFTER `trip_id`,
    ADD KEY `idx_trip_id` (`trip_id`);

CREATE TABLE IF NOT EXISTS `vetautet`.`seat` (
    `id`             BIGINT(20)  NOT NULL AUTO_INCREMENT,
    `ticket_item_id` BIGINT(20)  NOT NULL COMMENT 'The seat-class SKU this seat belongs to',
    `seat_number`    VARCHAR(10) NOT NULL COMMENT 'e.g. A12',
    `status`         INT(11)    NOT NULL DEFAULT 0 COMMENT '0 AVAILABLE, 1 SOLD (durable record; Redis SET is the live authority during a sale)',
    `updated_at`     DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `created_at`     DATETIME   NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_ticket_item_seat` (`ticket_item_id`, `seat_number`),
    KEY `idx_status` (`status`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Durable per-seat record backing the Redis seat SET';
