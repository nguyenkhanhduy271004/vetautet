-- Seats of expired or cancelled orders could never be booked again within the month: their rows kept
-- blocking UNIQUE(ticket_item_id, seat_number). Adds seat_held (see ticket_init.sql section 2.2) to the template
-- and every monthly table, and frees the seats of orders that are already closed. Safe to re-run.
-- Run it BEFORE deploying the version of the order service that uses it; the old version keeps working.
USE `vetautet`;

DROP PROCEDURE IF EXISTS `add_seat_held`;
DELIMITER //
CREATE PROCEDURE `add_seat_held`()
BEGIN
    DECLARE done INT DEFAULT 0;
    DECLARE details VARCHAR(64);
    DECLARE tables_cursor CURSOR FOR
        -- Only tables with the current layout; very old months may predate the seat key or the order status.
        SELECT DISTINCT i.table_name FROM information_schema.statistics i
        JOIN information_schema.columns c ON c.table_schema = i.table_schema AND c.column_name = 'status'
            AND c.table_name = REPLACE(i.table_name, '_details', '')
        WHERE i.table_schema = 'vetautet' AND i.index_name = 'uk_seat'
          AND i.table_name REGEXP '^ticket_order_details_(template|[0-9]{6})$';
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET done = 1;

    OPEN tables_cursor;
    each_table: LOOP
        FETCH tables_cursor INTO details;
        IF done THEN LEAVE each_table; END IF;

        IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                       WHERE table_schema = 'vetautet' AND table_name = details AND column_name = 'seat_held') THEN
            SET @ddl = CONCAT('ALTER TABLE `', details, '` ',
                'ADD COLUMN `seat_held` TINYINT NULL DEFAULT 1 ',
                'COMMENT ''1 while the order holds the seat, NULL once expired or cancelled'' AFTER `seat_number`, ',
                'DROP INDEX `uk_seat`, ADD UNIQUE KEY `uk_seat` (`ticket_item_id`, `seat_number`, `seat_held`)');
            PREPARE stmt FROM @ddl; EXECUTE stmt; DEALLOCATE PREPARE stmt;
        END IF;

        -- 5 CANCELLED, 6 FAILED, 8 EXPIRED
        SET @dml = CONCAT('UPDATE `', details, '` d JOIN `', REPLACE(details, '_details', ''), '` o ',
            'ON o.order_number = d.order_number SET d.seat_held = NULL WHERE o.status IN (5, 6, 8)');
        PREPARE stmt FROM @dml; EXECUTE stmt; DEALLOCATE PREPARE stmt;
    END LOOP;
    CLOSE tables_cursor;
END //
DELIMITER ;

CALL `add_seat_held`();
DROP PROCEDURE `add_seat_held`;
