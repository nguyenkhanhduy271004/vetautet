-- A customer who returns a ticket gets the price back less a fee, so a refund needs its own amount.
-- Run it BEFORE deploying the version of the order service that uses it; the old version keeps working.
-- Safe to re-run.
USE `vetautet`;

DROP PROCEDURE IF EXISTS `add_refund_amount`;
DELIMITER //
CREATE PROCEDURE `add_refund_amount`()
BEGIN
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = 'vetautet' AND table_name = 'payment_transaction' AND column_name = 'refund_amount') THEN
        ALTER TABLE `payment_transaction`
            ADD COLUMN `refund_amount` DECIMAL(15, 2) NULL DEFAULT NULL
                COMMENT 'What goes back to the customer, less any fee; NULL while no refund is due' AFTER `failure_reason`;
    END IF;
    -- 3 REFUNDED: until now always in full.
    UPDATE `payment_transaction` SET `refund_amount` = `amount`, `updated_at` = `updated_at`
    WHERE `status` = 3 AND `refund_amount` IS NULL;
END //
DELIMITER ;

CALL `add_refund_amount`();
DROP PROCEDURE `add_refund_amount`;
