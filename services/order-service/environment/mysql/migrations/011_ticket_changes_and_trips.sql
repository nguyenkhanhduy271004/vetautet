-- Concession fares, returning or exchanging single tickets, round trips, ticket checks at the gate, cancelled trips
-- and departure reminders. Only adds columns and tables. Safe to re-run.
-- Run it BEFORE deploying the version of the order service that uses it; the old version keeps working.
USE `vetautet`;

DROP PROCEDURE IF EXISTS `add_column_if_missing`;
DROP PROCEDURE IF EXISTS `add_ticket_change_columns`;
DELIMITER //
CREATE PROCEDURE `add_column_if_missing`(IN tbl VARCHAR(64), IN col VARCHAR(64), IN def VARCHAR(500))
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = 'vetautet' AND table_name = tbl AND column_name = col) THEN
        SET @ddl = CONCAT('ALTER TABLE `', tbl, '` ADD COLUMN `', col, '` ', def);
        PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
    END IF;
END //

CREATE PROCEDURE `add_ticket_change_columns`()
BEGIN
    DECLARE done INT DEFAULT 0;
    DECLARE tbl VARCHAR(64);
    -- Only tables with the current layout (see 006): very old months may predate it.
    DECLARE tables_cursor CURSOR FOR
        SELECT DISTINCT c.table_name FROM information_schema.columns c
        WHERE c.table_schema = 'vetautet' AND c.column_name = 'seat_held'
          AND c.table_name REGEXP '^ticket_order_details_(template|[0-9]{6})$';
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;

    OPEN tables_cursor;
    each_table: LOOP
        FETCH tables_cursor INTO tbl;
        IF done THEN LEAVE each_table; END IF;
        CALL `add_column_if_missing`(tbl, 'passenger_type', 'VARCHAR(20) NOT NULL DEFAULT ''ADULT'' COMMENT ''ADULT/CHILD/SENIOR/STUDENT/DISABLED''');
        CALL `add_column_if_missing`(tbl, 'returned_at', 'DATETIME NULL DEFAULT NULL COMMENT ''This ticket was returned or exchanged on its own''');
        CALL `add_column_if_missing`(tbl, 'refund_amount', 'DECIMAL(15,2) NULL DEFAULT NULL COMMENT ''Given back for this ticket alone''');
        CALL `add_column_if_missing`(tbl, 'exchanged_to', 'VARCHAR(50) NULL DEFAULT NULL COMMENT ''The order replacing this ticket; final once returned_at is set''');
        CALL `add_column_if_missing`(tbl, 'used_at', 'DATETIME NULL DEFAULT NULL COMMENT ''Checked at the gate''');
        SET tbl = REPLACE(tbl, '_details', '');
        CALL `add_column_if_missing`(tbl, 'paired_order', 'VARCHAR(50) NULL DEFAULT NULL COMMENT ''The other half of a round trip''');
        CALL `add_column_if_missing`(tbl, 'exchange_of', 'VARCHAR(50) NULL DEFAULT NULL COMMENT ''The order whose tickets this one replaces''');
    END LOOP;
    CLOSE tables_cursor;
END //
DELIMITER ;

CALL `add_ticket_change_columns`();
CALL `add_column_if_missing`('payment_attempt', 'paired_order', 'VARCHAR(50) NULL DEFAULT NULL COMMENT ''Paid together with order_number''');
DROP PROCEDURE `add_ticket_change_columns`;
DROP PROCEDURE `add_column_if_missing`;

SET @ddl = IF(EXISTS (SELECT 1 FROM information_schema.statistics WHERE table_schema = 'vetautet'
                      AND table_name = 'payment_attempt' AND index_name = 'idx_paired_order'),
              'DO 0', 'ALTER TABLE `payment_attempt` ADD KEY `idx_paired_order` (`paired_order`)');
PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS `payment_refund` (
    `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `refund_key`   VARCHAR(120)   NOT NULL COMMENT 'Names what the money is for, so it is only sent once',
    `txn_ref`      VARCHAR(64)    NOT NULL COMMENT 'The payment it is taken from; several refunds may share one',
    `order_number` VARCHAR(50)    NULL DEFAULT NULL,
    `amount`       DECIMAL(15, 2) NOT NULL,
    `done`         TINYINT(1)     NOT NULL DEFAULT 0,
    `by_job`       TINYINT(1)     NOT NULL DEFAULT 0 COMMENT '1 = RefundJob sends it; 0 = the saga does',
    `uncertain`    TINYINT(1)     NOT NULL DEFAULT 0 COMMENT '1 = a request got no answer and may have gone through',
    `failure`      VARCHAR(255)   NULL DEFAULT NULL,
    `next_try_at`  DATETIME       NOT NULL,
    `created_at`   DATETIME       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_refund_key` (`refund_key`),
    KEY `idx_txn_ref` (`txn_ref`),
    KEY `idx_due` (`done`, `by_job`, `next_try_at`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Every refund sent to a payment provider';

CREATE TABLE IF NOT EXISTS `seat_release` (
    `release_key`    VARCHAR(120) NOT NULL,
    `ticket_item_id` BIGINT       NOT NULL,
    `user_id`        BIGINT       NOT NULL,
    `seat_numbers`   VARCHAR(255) NOT NULL COMMENT 'Comma separated',
    `created_at`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`release_key`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Seats on their way back to Redis; rows live for seconds';

CREATE TABLE IF NOT EXISTS `departure_reminder` (
    `order_number` VARCHAR(50) NOT NULL,
    `created_at`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`order_number`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Orders already reminded of their departure';
