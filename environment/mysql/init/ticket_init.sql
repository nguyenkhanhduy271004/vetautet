-- =====================================================================================
-- vetautet - Tet train ticket platform
--
-- Layout of this schema:
--   1. Reference data (ticket, ticket_item)   - small, read-mostly
--   2. Monthly TEMPLATE tables                - orders + order details only
--   3. Per-order tables                       - payment, inventory, shipping, saga
--   4. outbox_message                         - rows live for seconds
--   5. Seed data
--
-- What is partitioned, and what is not:
--   ticket_order / ticket_order_details are split into one physical table per month
--   (ticket_order_202503, ticket_order_202504, ...). They are the only tables that grow without
--   bound - by the end of a Tet season they hold tens of millions of rows - and the only ones
--   under heavy write pressure during a sale. Split by month, the table being written to stays
--   small enough for its indexes to sit in memory, and retiring an old month is a DROP instead
--   of a multi-hour DELETE.
--
--   payment_transaction, inventory_reservation, shipping_order, saga_instance and saga_step_log
--   are one row per order and stay as single tables. Splitting them would multiply the
--   operational surface for no real gain, and keeping them whole keeps two guarantees global
--   rather than per month: UNIQUE(saga_step_log.message_id), which is what makes Kafka
--   redelivery safe, and UNIQUE(order_number) in the other three.
--
-- Why templates: rather than repeating the DDL for every month, each partitioned family has a
-- `_template` table and new months are created with `CREATE TABLE ... LIKE <family>_template`,
-- which copies columns, indexes and constraints exactly. MonthlyPartitionManager does this at
-- startup and nightly, keeping three months ahead, so the first order of a new month never has
-- to wait on DDL.
-- =====================================================================================

CREATE DATABASE IF NOT EXISTS vetautet
    DEFAULT CHARSET = utf8mb4
    COLLATE = utf8mb4_unicode_ci;

USE `vetautet`;

-- =====================================================================================
-- 1. REFERENCE DATA
-- =====================================================================================

-- 1.1 ticket - a sale event
CREATE TABLE IF NOT EXISTS `vetautet`.`ticket` (
     `id` BIGINT(20)  NOT NULL AUTO_INCREMENT COMMENT 'Primary key',
    `name` VARCHAR(50) NOT NULL COMMENT 'ticket name',
    `desc` TEXT COMMENT 'ticket description',
    `start_time` DATETIME NOT NULL COMMENT 'ticket sale start time',
    `end_time` DATETIME    NOT NULL COMMENT 'ticket sale end time',
    `status`   INT(11) NOT NULL DEFAULT 0 COMMENT 'ticket sale activity status', -- 0: deactive, 1: activity
    `updated_at` DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Last update time',
    `created_at`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Creation time',
    PRIMARY KEY (`id`),
    KEY `idx_end_time` (`end_time`), -- Very high query runtime
    KEY `idx_start_time` (`start_time`), -- Very high query runtime
    KEY `idx_status` (`status`) -- Very high query runtime
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'ticket table';

-- 1.2 ticket_item - a sellable ticket class. `stock_available` here is the durable record;
--     during a sale the live counter is the matching key in Redis, and this column catches up
--     asynchronously in the saga's INVENTORY step.
CREATE TABLE IF NOT EXISTS `vetautet`.`ticket_item` (
    `id` BIGINT(20)  NOT NULL AUTO_INCREMENT COMMENT 'Primary key',
    `name` VARCHAR(50) NOT NULL COMMENT 'Ticket title',
    `description` TEXT COMMENT 'Ticket description',
    `stock_initial` INT(11) NOT NULL DEFAULT 0 COMMENT 'Initial stock quantity (e.g., 1000 tickets)',
    `stock_available` INT(11) NOT NULL DEFAULT 0 COMMENT 'Current available stock (e.g., 900 tickets)',
    `is_stock_prepared` BOOLEAN NOT NULL DEFAULT 0 COMMENT 'Indicates if stock is pre-warmed (0/1)',
    `price_original` BIGINT(20) NOT NULL COMMENT 'Original ticket price',
    `price_flash` BIGINT(20) NOT NULL COMMENT 'Discounted price during flash sale',
    `sale_start_time` DATETIME NOT NULL COMMENT 'Flash sale start time',
    `sale_end_time` DATETIME NOT NULL COMMENT 'Flash sale end time',
    `status` INT(11) NOT NULL DEFAULT 0 COMMENT 'Ticket status (e.g., active/inactive)',
    `activity_id` BIGINT(20) NOT NULL COMMENT 'ID of associated activity',
    `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Timestamp of the last update',
    `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP COMMENT 'Creation timestamp',
    PRIMARY KEY (`id`),
    KEY `idx_end_time` (`sale_end_time`),
    KEY `idx_start_time` (`sale_start_time`),
    KEY `idx_status` (`status`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Table for ticket details';

-- =====================================================================================
-- 2. MONTHLY TEMPLATE TABLES  (orders and order details only)
--    Never inserted into. Cloned per month by MonthlyPartitionManager.
-- =====================================================================================

-- 2.1 Orders
CREATE TABLE IF NOT EXISTS `vetautet`.`ticket_order_template` (
    `id`              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT COMMENT 'Surrogate key',
    `order_number`    VARCHAR(50)     NOT NULL COMMENT 'ORD + yyyyMM + 12 digits; the month drives the partition',
    `user_id`         BIGINT          NOT NULL COMMENT 'Buyer',
    `ticket_item_id`  BIGINT          NOT NULL COMMENT 'Ticket class ordered',
    `quantity`        INT             NOT NULL COMMENT 'Number of seats',
    `total_amount`    DECIMAL(15, 2)  NOT NULL COMMENT 'Total payable',
    `terminal_id`     VARCHAR(20)     NOT NULL DEFAULT 'WEB' COMMENT 'Sales channel',
    `order_date`      DATETIME        NOT NULL COMMENT 'When the order was placed',
    `order_notes`     VARCHAR(255)    NULL DEFAULT NULL,
    `status`          INT             NOT NULL DEFAULT 0 COMMENT '0 CREATED(awaiting payment),1 PAID,2 INVENTORY_CONFIRMED,3 SHIPPING_ARRANGED,4 COMPLETED,5 CANCELLED,6 FAILED,7 PAYMENT_PROCESSING,8 EXPIRED',
    `idempotency_key` VARCHAR(64)     NULL DEFAULT NULL COMMENT 'Client-supplied retry key',
    `version`         INT             NOT NULL DEFAULT 0 COMMENT 'Optimistic lock for status CAS',
    `created_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`) USING BTREE,
    UNIQUE KEY `uk_order_number` (`order_number`),
    -- The database-level half of idempotency. Redis is the fast path; this still holds when a
    -- Redis failover loses the key and the client retries. NULLs are allowed to repeat in MySQL,
    -- so orders without a key are unaffected.
    UNIQUE KEY `uk_user_idempotency` (`user_id`, `idempotency_key`),
    KEY `idx_user_id` (`user_id`),
    KEY `idx_status` (`status`),
    KEY `idx_order_date` (`order_date`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'TEMPLATE - cloned per month as ticket_order_yyyyMM';

-- 2.2 Order details - one row per passenger
CREATE TABLE IF NOT EXISTS `vetautet`.`ticket_order_details_template` (
    `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `ticket_item_id`    BIGINT UNSIGNED NOT NULL COMMENT 'Ticket class',
    `order_number`      VARCHAR(50)     NOT NULL COMMENT 'Parent order',
    `passenger_name`    VARCHAR(100)    NOT NULL COMMENT 'Passenger full name',
    `passenger_id`      VARCHAR(20)     NOT NULL COMMENT 'National ID or passport number',
    `departure_station` VARCHAR(10)     NOT NULL COMMENT 'Departure station code (e.g., SGN)',
    `arrival_station`   VARCHAR(10)     NOT NULL COMMENT 'Arrival station code (e.g., HAN)',
    `departure_time`    DATETIME        NULL DEFAULT NULL,
    `seat_class`        VARCHAR(20)     NOT NULL COMMENT 'Economy/Business/First',
    `seat_number`       VARCHAR(10)     NULL DEFAULT NULL,
    `ticket_price`      DECIMAL(15, 2)  NOT NULL,
    `created_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`) USING BTREE,
    KEY `idx_order_number` (`order_number`),
    KEY `idx_ticket_item_id` (`ticket_item_id`),
    KEY `idx_departure` (`departure_time`, `departure_station`),
    -- Two orders can never hold the same physical seat. The counters in Redis stop oversell at
    -- the aggregate level; this stops it at the individual seat.
    UNIQUE KEY `uk_seat` (`ticket_item_id`, `seat_number`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'TEMPLATE - cloned per month as ticket_order_details_yyyyMM';

-- =====================================================================================
-- 3. PER-ORDER TABLES - single tables, one row per order, not partitioned
-- =====================================================================================

-- 3.1 Payments
CREATE TABLE IF NOT EXISTS `vetautet`.`payment_transaction` (
    `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_number`   VARCHAR(50)     NOT NULL,
    `user_id`        BIGINT          NOT NULL,
    `amount`         DECIMAL(15, 2)  NOT NULL,
    `payment_method` VARCHAR(30)     NOT NULL COMMENT 'VNPAY/MOMO/BANK_TRANSFER/CASH',
    `gateway_txn_id` VARCHAR(64)     NULL DEFAULT NULL COMMENT 'Provider transaction id',
    `status`         INT             NOT NULL DEFAULT 0 COMMENT '0 PENDING,1 CAPTURED,2 FAILED,3 REFUNDED',
    `failure_reason` VARCHAR(255)    NULL DEFAULT NULL,
    `paid_at`        DATETIME        NULL DEFAULT NULL,
    `refunded_at`    DATETIME        NULL DEFAULT NULL,
    `created_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`) USING BTREE,
    -- One charge per order. This constraint IS the idempotency of the PAYMENT step: a redelivered
    -- Kafka message hits it, INSERT IGNORE reports 0 rows, and the consumer returns the original
    -- outcome instead of charging the customer twice.
    UNIQUE KEY `uk_order_number` (`order_number`),
    KEY `idx_user_id` (`user_id`),
    KEY `idx_status` (`status`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'payment_transaction';

-- 3.2 Inventory reservations
CREATE TABLE IF NOT EXISTS `vetautet`.`inventory_reservation` (
    `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_number`   VARCHAR(50)     NOT NULL,
    `ticket_item_id` BIGINT          NOT NULL,
    `quantity`       INT             NOT NULL,
    `status`         INT             NOT NULL DEFAULT 0 COMMENT '0 RESERVED,1 CONFIRMED,2 RELEASED',
    `confirmed_at`   DATETIME        NULL DEFAULT NULL,
    `released_at`    DATETIME        NULL DEFAULT NULL,
    `created_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`) USING BTREE,
    -- One reservation per order: the latch that stops a redelivered message decrementing twice.
    UNIQUE KEY `uk_order_number` (`order_number`),
    KEY `idx_ticket_item_id` (`ticket_item_id`),
    KEY `idx_status` (`status`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'inventory_reservation';

-- 3.3 Shipping / ticket issuance
CREATE TABLE IF NOT EXISTS `vetautet`.`shipping_order` (
    `id`                BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `order_number`      VARCHAR(50)     NOT NULL,
    `user_id`           BIGINT          NOT NULL,
    `delivery_method`   VARCHAR(20)     NOT NULL DEFAULT 'E_TICKET' COMMENT 'E_TICKET/PICKUP/COURIER',
    `recipient_contact` VARCHAR(120)    NULL DEFAULT NULL COMMENT 'Email / phone / address',
    `recipient_name`    VARCHAR(100)    NULL DEFAULT NULL,
    `tracking_code`     VARCHAR(64)     NULL DEFAULT NULL COMMENT 'E-ticket lookup or waybill code',
    `status`            INT             NOT NULL DEFAULT 0 COMMENT '0 PENDING,1 ISSUED,2 DELIVERED,3 CANCELLED',
    `failure_reason`    VARCHAR(255)    NULL DEFAULT NULL,
    `issued_at`         DATETIME        NULL DEFAULT NULL,
    `cancelled_at`      DATETIME        NULL DEFAULT NULL,
    `created_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`) USING BTREE,
    UNIQUE KEY `uk_order_number` (`order_number`),
    KEY `idx_user_id` (`user_id`),
    KEY `idx_status` (`status`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'shipping_order';

-- 3.4 Saga instances
CREATE TABLE IF NOT EXISTS `vetautet`.`saga_instance` (
    `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `saga_id`      VARCHAR(36)     NOT NULL COMMENT 'UUID',
    `order_number` VARCHAR(50)     NOT NULL,
    `current_step` INT             NOT NULL DEFAULT 0 COMMENT '0 ORDER,1 PAYMENT,2 INVENTORY,3 SHIPPING,4 DONE',
    `status`       INT             NOT NULL DEFAULT 0 COMMENT '0 RUNNING,1 COMPLETED,2 COMPENSATING,3 COMPENSATED,4 FAILED',
    `payload`      TEXT            NULL DEFAULT NULL,
    `last_error`   VARCHAR(500)    NULL DEFAULT NULL,
    `version`      INT             NOT NULL DEFAULT 0 COMMENT 'CAS guard for step transitions',
    `created_at`   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`) USING BTREE,
    UNIQUE KEY `uk_saga_id` (`saga_id`),
    UNIQUE KEY `uk_order_number` (`order_number`),
    -- Covers the reconciliation sweep: WHERE status IN (0,2) AND updated_at < ?
    KEY `idx_status_updated` (`status`, `updated_at`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'saga_instance';

-- 3.5 Saga step journal
CREATE TABLE IF NOT EXISTS `vetautet`.`saga_step_log` (
    `id`           BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `saga_id`      VARCHAR(36)     NOT NULL,
    `order_number` VARCHAR(50)     NOT NULL,
    `step`         INT             NOT NULL,
    `result`       VARCHAR(20)     NOT NULL COMMENT 'SUCCESS/FAILED/COMPENSATED',
    `message_id`   VARCHAR(64)     NOT NULL COMMENT 'Kafka message id',
    `detail`       VARCHAR(500)    NULL DEFAULT NULL,
    `created_at`   DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`) USING BTREE,
    -- The consumer-side idempotency latch. Kafka delivers at least once; this makes sure a
    -- message that arrives twice is only acted on once.
    UNIQUE KEY `uk_message_id` (`message_id`),
    KEY `idx_order_number` (`order_number`),
    KEY `idx_saga_id` (`saga_id`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'saga_step_log';

-- =====================================================================================
-- 4. OUTBOX - rows live seconds before being purged
-- =====================================================================================
CREATE TABLE IF NOT EXISTS `vetautet`.`outbox_message` (
    `id`             BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
    `message_id`     VARCHAR(64)     NOT NULL,
    `aggregate_type` VARCHAR(30)     NOT NULL COMMENT 'ORDER/PAYMENT/INVENTORY/SHIPPING/SAGA',
    `aggregate_id`   VARCHAR(50)     NOT NULL COMMENT 'Order number',
    `topic`          VARCHAR(120)    NOT NULL,
    `message_key`    VARCHAR(50)     NOT NULL COMMENT 'Kafka key - the order number',
    `payload`        TEXT            NOT NULL,
    `status`         INT             NOT NULL DEFAULT 0 COMMENT '0 NEW,1 SENT,2 DEAD',
    `retry_count`    INT             NOT NULL DEFAULT 0,
    `last_error`     VARCHAR(500)    NULL DEFAULT NULL,
    `created_at`     DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `sent_at`        DATETIME        NULL DEFAULT NULL,
    PRIMARY KEY (`id`) USING BTREE,
    UNIQUE KEY `uk_message_id` (`message_id`),
    -- Serves the dispatcher query: WHERE status = 0 AND retry_count < 10 ORDER BY id
    KEY `idx_status_id` (`status`, `id`),
    KEY `idx_sent_at` (`sent_at`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Transactional outbox';

-- =====================================================================================
-- 5. SEED DATA
-- =====================================================================================

INSERT INTO `vetautet`.`ticket` (`name`, `desc`, `start_time`, `end_time`, `status`, `updated_at`, `created_at`)
VALUES
    ('Đợt Mở Bán Vé Ngày 12/12', 'Sự kiện mở bán vé đặc biệt cho ngày 12/12', '2024-12-12 00:00:00', '2024-12-12 23:59:59', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('Đợt Mở Bán Vé Ngày 01/01', 'Sự kiện mở bán vé cho ngày đầu năm mới 01/01', '2025-01-01 00:00:00', '2025-01-01 23:59:59', 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

INSERT INTO `vetautet`.`ticket_item` (`name`, `description`, `stock_initial`, `stock_available`, `is_stock_prepared`, `price_original`, `price_flash`, `sale_start_time`, `sale_end_time`, `status`, `activity_id`, `updated_at`, `created_at`)
VALUES
    -- Ticket items for the 12/12 event
    ('Vé Sự Kiện 12/12 - Hạng Phổ Thông', 'Vé phổ thông cho sự kiện ngày 12/12', 1000, 1000, 0, 100000, 10000, '2024-12-12 00:00:00', '2024-12-12 23:59:59', 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('Vé Sự Kiện 12/12 - Hạng VIP', 'Vé VIP cho sự kiện ngày 12/12', 500, 500, 0, 200000, 15000, '2024-12-12 00:00:00', '2024-12-12 23:59:59', 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),

    -- Ticket items for the 01/01 event
    ('Vé Sự Kiện 01/01 - Hạng Phổ Thông', 'Vé phổ thông cho sự kiện ngày 01/01', 2000, 2000, 0, 100000, 10000, '2025-01-01 00:00:00', '2025-01-01 23:59:59', 1, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    ('Vé Sự Kiện 01/01 - Hạng VIP', 'Vé VIP cho sự kiện ngày 01/01', 1000, 1000, 0, 200000, 15000, '2025-01-01 00:00:00', '2025-01-01 23:59:59', 1, 2, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);

-- =====================================================================================
-- 6. NOTE ON MONTHLY TABLES
--
-- No `ticket_order_202503`-style tables are created here on purpose. MonthlyPartitionManager
-- creates the current month plus `vetautet.partition.lookahead-months` future months on startup
-- and again nightly, cloning the two templates above. To create them by hand, the pattern is:
--
--   CREATE TABLE IF NOT EXISTS `ticket_order_202503`         LIKE `ticket_order_template`;
--   CREATE TABLE IF NOT EXISTS `ticket_order_details_202503` LIKE `ticket_order_details_template`;
--
-- Retiring an old month is a DROP of those two tables, after archiving. Because the month is
-- embedded in the order number, every order row always lives in one month - including an order
-- placed at 23:59 on the last day and paid the next morning.
--
-- The per-order tables in section 3 keep their rows for those retired orders. If that ever
-- matters, delete them by joining on order_number, or add a scheduled purge - it is a plain
-- DELETE against a much smaller table, not the tens of millions of rows the order tables hold.
-- =====================================================================================
