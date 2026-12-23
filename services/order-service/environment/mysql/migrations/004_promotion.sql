-- Adds promotions (see ticket_init.sql section 1.4) to an already-running database. Safe to re-run.
-- Run it BEFORE deploying the version of the order service that reads these tables.
USE `vetautet`;

CREATE TABLE IF NOT EXISTS `vetautet`.`promotion` (
    `id`               BIGINT       NOT NULL AUTO_INCREMENT,
    `kind`             VARCHAR(20)  NOT NULL COMMENT 'FLASH_SALE / SPECIAL_EVENT',
    `name`             VARCHAR(80)  NOT NULL COMMENT 'Shown to customers',
    `description`      VARCHAR(300) NOT NULL DEFAULT '' COMMENT 'Shown to customers',
    `discount_percent` INT          NOT NULL DEFAULT 0 COMMENT '0 = announcement without a discount',
    `starts_at`        DATETIME     NOT NULL,
    `ends_at`          DATETIME     NOT NULL COMMENT 'Exclusive',
    `published`        TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '0 draft: customers see nothing and prices do not change',
    `updated_at`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    `created_at`       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    KEY `idx_running` (`published`, `ends_at`, `starts_at`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Flash sales and special events';

-- sale_price is fixed when the promotion is saved. ticket_item is never modified: the price goes back by
-- itself once the promotion ends, and the lowest running price wins when promotions overlap.
CREATE TABLE IF NOT EXISTS `vetautet`.`promotion_item` (
    `promotion_id`   BIGINT NOT NULL,
    `ticket_item_id` BIGINT NOT NULL,
    `sale_price`     BIGINT NOT NULL,
    PRIMARY KEY (`promotion_id`, `ticket_item_id`),
    KEY `idx_ticket_item` (`ticket_item_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Seat classes sold at a promotion price';
