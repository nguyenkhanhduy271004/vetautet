-- One row per seat an order holds, whatever month the order was placed in. uk_seat lives in the monthly
-- detail tables, so it cannot see that a seat was already sold the month before (Tet tickets sell for months).
-- Run it BEFORE deploying the version of the order service that uses it; the old version keeps working.
-- Run it AGAIN once the old version is stopped: orders it placed or closed in between are not in the table.
-- Safe to re-run at any time, also while the new version is selling.
USE `vetautet`;

CREATE TABLE IF NOT EXISTS `seat_hold` (
    `ticket_item_id` BIGINT      NOT NULL,
    `seat_number`    VARCHAR(10) NOT NULL,
    `order_number`   VARCHAR(50) NOT NULL COMMENT 'The order holding the seat; the row goes when it expires or is cancelled',
    `created_at`     DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ticket_item_id`, `seat_number`),
    KEY `idx_order_number` (`order_number`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Seats held by an order, across all months';

DROP PROCEDURE IF EXISTS `sync_seat_hold`;
DELIMITER //
CREATE PROCEDURE `sync_seat_hold`()
BEGIN
    DECLARE done INT DEFAULT 0;
    DECLARE pass INT DEFAULT 1;
    DECLARE details VARCHAR(64);
    DECLARE tables_cursor CURSOR FOR
        SELECT c.table_name FROM information_schema.columns c
        WHERE c.table_schema = 'vetautet' AND c.column_name = 'seat_held'
          AND c.table_name REGEXP '^ticket_order_details_[0-9]{6}$'
        ORDER BY c.table_name;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;

    DROP TEMPORARY TABLE IF EXISTS `seat_conflict`;
    CREATE TEMPORARY TABLE `seat_conflict` (
        `ticket_item_id` BIGINT, `seat_number` VARCHAR(10), `kept_for` VARCHAR(50), `also_sold_to` VARCHAR(50));

    -- 1: drop seats whose order let go of them, 2: add the held ones, 3: list seats held twice.
    -- Every month finishes a pass before the next one starts: a seat may move from one month's order to another's.
    WHILE pass <= 3 DO
        SET done = 0;
        OPEN tables_cursor;
        each_table: LOOP
            FETCH tables_cursor INTO details;
            IF done THEN LEAVE each_table; END IF;

            SET @on_seat = ' ON h.ticket_item_id = d.ticket_item_id AND h.seat_number = d.seat_number ';
            SET @dml = CASE pass
                WHEN 1 THEN CONCAT('DELETE h FROM `seat_hold` h JOIN `', details, '` d', @on_seat,
                    'AND h.order_number = d.order_number WHERE d.seat_held IS NULL')
                WHEN 2 THEN CONCAT('INSERT IGNORE INTO `seat_hold` (ticket_item_id, seat_number, order_number) ',
                    'SELECT ticket_item_id, seat_number, order_number FROM `', details, '` ',
                    'WHERE seat_held = 1 AND seat_number IS NOT NULL')
                ELSE CONCAT('INSERT INTO `seat_conflict` ',
                    'SELECT d.ticket_item_id, d.seat_number, h.order_number, d.order_number ',
                    'FROM `', details, '` d JOIN `seat_hold` h', @on_seat,
                    'WHERE d.seat_held = 1 AND h.order_number <> d.order_number')
            END;
            PREPARE stmt FROM @dml; EXECUTE stmt; DEALLOCATE PREPARE stmt;
        END LOOP;
        CLOSE tables_cursor;
        SET pass = pass + 1;
    END WHILE;

    -- Normally empty. A row here is a seat already sold twice in different months: contact one of the customers.
    SELECT * FROM `seat_conflict`;
    DROP TEMPORARY TABLE `seat_conflict`;
END //
DELIMITER ;

CALL `sync_seat_hold`();
DROP PROCEDURE `sync_seat_hold`;
