-- A promotion can be limited to a number of tickets ("the first 50"). promotion_use says which orders hold how many.
-- Run it BEFORE deploying the version of the order service that uses it; the old version keeps working.
-- Safe to re-run.
USE `vetautet`;

DROP PROCEDURE IF EXISTS `add_promotion_limit`;
DELIMITER //
CREATE PROCEDURE `add_promotion_limit`()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = 'vetautet' AND table_name = 'promotion' AND column_name = 'max_tickets') THEN
        ALTER TABLE `promotion`
            ADD COLUMN `max_tickets` INT NOT NULL DEFAULT 0
                COMMENT 'Tickets sold at the promotion price at most; 0 = no limit' AFTER `published`,
            ADD COLUMN `tickets_sold` INT NOT NULL DEFAULT 0
                COMMENT 'Kept up to date only while max_tickets > 0; see promotion_use' AFTER `max_tickets`;
    END IF;
END //
DELIMITER ;

CALL `add_promotion_limit`();
DROP PROCEDURE `add_promotion_limit`;

CREATE TABLE IF NOT EXISTS `promotion_use` (
    `order_number` VARCHAR(50) NOT NULL COMMENT 'The row goes when the order expires or is cancelled',
    `promotion_id` BIGINT      NOT NULL,
    `quantity`     INT         NOT NULL,
    `created_at`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`order_number`),
    KEY `idx_promotion` (`promotion_id`, `quantity`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Orders placed at a promotion price';
