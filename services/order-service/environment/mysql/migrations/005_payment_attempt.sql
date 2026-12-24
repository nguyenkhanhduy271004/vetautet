-- Adds payment_attempt (see ticket_init.sql section 3.1b) to an already-running database. Safe to re-run.
-- Run it BEFORE deploying the version of the order service that uses it.
USE `vetautet`;

CREATE TABLE IF NOT EXISTS `vetautet`.`payment_attempt` (
    `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `txn_ref`         VARCHAR(64)     NOT NULL COMMENT 'vnp_TxnRef / MoMo orderId',
    `order_number`    VARCHAR(50)     NOT NULL,
    `user_id`         BIGINT          NOT NULL,
    `provider`        VARCHAR(20)     NOT NULL COMMENT 'vnpay / momo',
    `payment_method`  VARCHAR(30)     NOT NULL,
    `amount`          DECIMAL(15, 2)  NOT NULL,
    `status`          VARCHAR(20)     NOT NULL COMMENT 'PENDING/PAID/FAILED/REFUND_DUE/REFUNDED',
    `provider_txn_id` VARCHAR(64)     NULL DEFAULT NULL,
    `failure_code`    VARCHAR(50)     NULL DEFAULT NULL,
    `return_url`      VARCHAR(500)    NULL DEFAULT NULL COMMENT 'Where the customer goes after the payment page',
    `created_at`      DATETIME        NOT NULL,
    `expires_at`      DATETIME        NOT NULL,
    `updated_at`      DATETIME        NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_txn_ref` (`txn_ref`),
    KEY `idx_order_status` (`order_number`, `status`),
    KEY `idx_status_updated` (`status`, `updated_at`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Visits to VNPAY / MoMo payment pages';
