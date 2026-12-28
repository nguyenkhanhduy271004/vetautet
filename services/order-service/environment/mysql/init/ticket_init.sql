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

-- 1.3 station / route / train_trip / seat - real train catalog data, layered on top of the
--     ticket/ticket_item flash-sale mechanism rather than replacing it: a `train_trip` is sold
--     through ordinary `ticket_item` rows (one per seat class), so the existing Redis stock
--     counter, saga and partitioning machinery needs no changes for this to work. `seat` is the
--     durable record of individual seats per ticket_item; the live authority during a sale is the
--     matching Redis SET (see RedisKeys.seatSet / StockLuaScripts.RESERVE_SEATS), exactly mirroring
--     how `ticket_item.stock_available` relates to its Redis counter.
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

-- ticket_item gains two nullable columns linking a seat-class SKU to a real trip. NULL = legacy
-- flash-sale item, unaffected by anything below.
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

-- 1.4 promotion - flash sales and special events set up in the back office.
CREATE TABLE IF NOT EXISTS `vetautet`.`promotion` (
    `id`               BIGINT       NOT NULL AUTO_INCREMENT,
    `kind`             VARCHAR(20)  NOT NULL COMMENT 'FLASH_SALE / SPECIAL_EVENT',
    `name`             VARCHAR(80)  NOT NULL COMMENT 'Shown to customers',
    `description`      VARCHAR(300) NOT NULL DEFAULT '' COMMENT 'Shown to customers',
    `discount_percent` INT          NOT NULL DEFAULT 0 COMMENT '0 = announcement without a discount',
    `starts_at`        DATETIME     NOT NULL,
    `ends_at`          DATETIME     NOT NULL COMMENT 'Exclusive',
    `published`        TINYINT(1)   NOT NULL DEFAULT 0 COMMENT '0 draft: customers see nothing and prices do not change',
    `max_tickets`      INT          NOT NULL DEFAULT 0 COMMENT 'Tickets sold at the promotion price at most; 0 = no limit',
    `tickets_sold`     INT          NOT NULL DEFAULT 0 COMMENT 'Kept up to date only while max_tickets > 0; see promotion_use',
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

CREATE TABLE IF NOT EXISTS `vetautet`.`promotion_use` (
    `order_number` VARCHAR(50) NOT NULL COMMENT 'The row goes when the order expires or is cancelled',
    `promotion_id` BIGINT      NOT NULL,
    `quantity`     INT         NOT NULL,
    `created_at`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`order_number`),
    KEY `idx_promotion` (`promotion_id`, `quantity`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Orders placed at a promotion price';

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
    `paired_order`    VARCHAR(50)     NULL DEFAULT NULL COMMENT 'The other half of a round trip',
    `exchange_of`     VARCHAR(50)     NULL DEFAULT NULL COMMENT 'The order whose tickets this one replaces',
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
    `seat_held`         TINYINT         NULL DEFAULT 1 COMMENT '1 while the order holds the seat, NULL once expired or cancelled',
    `ticket_price`      DECIMAL(15, 2)  NOT NULL,
    `passenger_type`    VARCHAR(20)     NOT NULL DEFAULT 'ADULT' COMMENT 'ADULT/CHILD/SENIOR/STUDENT/DISABLED',
    `returned_at`       DATETIME        NULL DEFAULT NULL COMMENT 'This ticket was returned or exchanged on its own',
    `refund_amount`     DECIMAL(15, 2)  NULL DEFAULT NULL COMMENT 'Given back for this ticket alone',
    `exchanged_to`      VARCHAR(50)     NULL DEFAULT NULL COMMENT 'The order replacing this ticket; final once returned_at is set',
    `used_at`           DATETIME        NULL DEFAULT NULL COMMENT 'Checked at the gate',
    `created_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updated_at`        DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`id`) USING BTREE,
    KEY `idx_order_number` (`order_number`),
    KEY `idx_ticket_item_id` (`ticket_item_id`),
    KEY `idx_departure` (`departure_time`, `departure_station`),
    -- Two orders can never hold the same physical seat. The counters in Redis stop oversell at
    -- the aggregate level; this stops it at the individual seat. NULLs may repeat in a unique key,
    -- so a seat given back by an expired or cancelled order can be sold again.
    UNIQUE KEY `uk_seat` (`ticket_item_id`, `seat_number`, `seat_held`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'TEMPLATE - cloned per month as ticket_order_details_yyyyMM';

-- =====================================================================================
-- 3. PER-ORDER TABLES - single tables, one row per order, not partitioned
-- =====================================================================================

-- 3.0 Seats held by an order, across all months: uk_seat above only sees one month.
CREATE TABLE IF NOT EXISTS `vetautet`.`seat_hold` (
    `ticket_item_id` BIGINT      NOT NULL,
    `seat_number`    VARCHAR(10) NOT NULL,
    `order_number`   VARCHAR(50) NOT NULL COMMENT 'The order holding the seat; the row goes when it expires or is cancelled',
    `created_at`     DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`ticket_item_id`, `seat_number`),
    KEY `idx_order_number` (`order_number`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Seats held by an order, across all months';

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
    `refund_amount`  DECIMAL(15, 2)  NULL DEFAULT NULL COMMENT 'What goes back to the customer, less any fee; NULL while no refund is due',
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

-- 3.1b Payment pages opened for an order; several are possible (customer went back and chose again)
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
    `paired_order`    VARCHAR(50)     NULL DEFAULT NULL COMMENT 'Paid together with order_number',
    `created_at`      DATETIME        NOT NULL,
    `expires_at`      DATETIME        NOT NULL,
    `updated_at`      DATETIME        NOT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uk_txn_ref` (`txn_ref`),
    KEY `idx_order_status` (`order_number`, `status`),
    KEY `idx_paired_order` (`paired_order`),
    KEY `idx_status_updated` (`status`, `updated_at`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Visits to VNPAY / MoMo payment pages';

CREATE TABLE IF NOT EXISTS `vetautet`.`payment_refund` (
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

CREATE TABLE IF NOT EXISTS `vetautet`.`seat_release` (
    `release_key`    VARCHAR(120) NOT NULL,
    `ticket_item_id` BIGINT       NOT NULL,
    `user_id`        BIGINT       NOT NULL,
    `seat_numbers`   VARCHAR(255) NOT NULL COMMENT 'Comma separated',
    `created_at`     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`release_key`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Seats on their way back to Redis; rows live for seconds';

CREATE TABLE IF NOT EXISTS `vetautet`.`departure_reminder` (
    `order_number` VARCHAR(50) NOT NULL,
    `created_at`   DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`order_number`)
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci COMMENT = 'Orders already reminded of their departure';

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

-- 5.1 Real route/schedule/seat catalog (station/route/train_trip/seat - see section 1.3).
-- Mirrored 1:1 in environment/mysql/migrations/003_seed_route_data.sql, which applies the same
-- rows to an already-running dev database (this file only runs on a fresh volume).

-- One long-running "activity" ticket row for the continuous train-ticket catalog, since
-- ticket_item.activity_id is NOT NULL. Flash-sale events get their own ticket row each (above);
-- every trip-linked ticket_item below just shares this one perpetually-active parent instead.
INSERT INTO `vetautet`.`ticket` (`name`, `desc`, `start_time`, `end_time`, `status`)
VALUES ('Bán Vé Tàu Hỏa Thường Xuyên', 'Bán vé các chuyến tàu hỏa thực tế theo tuyến và giờ chạy', '2026-01-01 00:00:00', '2027-12-31 23:59:59', 1);
SET @train_activity_id = LAST_INSERT_ID();

INSERT INTO `vetautet`.`station` (`code`, `name`, `region`) VALUES
    ('SGN', 'Sài Gòn',   'Miền Nam'),
    ('HAN', 'Hà Nội',    'Miền Bắc'),
    ('DAD', 'Đà Nẵng',   'Miền Trung'),
    ('NTR', 'Nha Trang', 'Miền Trung'),
    ('HUE', 'Huế',       'Miền Trung');

SET @st_sgn = (SELECT id FROM `vetautet`.`station` WHERE code = 'SGN');
SET @st_han = (SELECT id FROM `vetautet`.`station` WHERE code = 'HAN');
SET @st_ntr = (SELECT id FROM `vetautet`.`station` WHERE code = 'NTR');

-- Routes: SGN -> HAN (the classic Reunification Express run) and SGN -> NTR (short hop)
INSERT INTO `vetautet`.`route` (`origin_station_id`, `destination_station_id`, `distance_km`)
VALUES (@st_sgn, @st_han, 1726);
SET @route_sgn_han = LAST_INSERT_ID();

INSERT INTO `vetautet`.`route` (`origin_station_id`, `destination_station_id`, `distance_km`)
VALUES (@st_sgn, @st_ntr, 411);
SET @route_sgn_ntr = LAST_INSERT_ID();

-- Train trips - near-future departures relative to 2026-11-24 (when this seed was written)
INSERT INTO `vetautet`.`train_trip` (`route_id`, `train_name`, `departure_time`, `arrival_time`, `status`)
VALUES (@route_sgn_han, 'SE4', '2026-11-27 19:30:00', '2026-11-29 05:30:00', 1);
SET @trip_se4 = LAST_INSERT_ID();

INSERT INTO `vetautet`.`train_trip` (`route_id`, `train_name`, `departure_time`, `arrival_time`, `status`)
VALUES (@route_sgn_han, 'SE8', '2026-11-28 06:00:00', '2026-11-29 16:00:00', 1);
SET @trip_se8 = LAST_INSERT_ID();

INSERT INTO `vetautet`.`train_trip` (`route_id`, `train_name`, `departure_time`, `arrival_time`, `status`)
VALUES (@route_sgn_han, 'SE6', '2026-11-30 15:30:00', '2026-12-02 01:30:00', 1);
SET @trip_se6 = LAST_INSERT_ID();

INSERT INTO `vetautet`.`train_trip` (`route_id`, `train_name`, `departure_time`, `arrival_time`, `status`)
VALUES (@route_sgn_ntr, 'SNT1', '2026-11-27 20:00:00', '2026-11-28 05:30:00', 1);
SET @trip_snt1 = LAST_INSERT_ID();

INSERT INTO `vetautet`.`train_trip` (`route_id`, `train_name`, `departure_time`, `arrival_time`, `status`)
VALUES (@route_sgn_ntr, 'SNT2', '2026-11-28 08:00:00', '2026-11-28 17:30:00', 1);
SET @trip_snt2 = LAST_INSERT_ID();

INSERT INTO `vetautet`.`train_trip` (`route_id`, `train_name`, `departure_time`, `arrival_time`, `status`)
VALUES (@route_sgn_ntr, 'SNT3', '2026-11-29 21:00:00', '2026-11-30 06:30:00', 1);
SET @trip_snt3 = LAST_INSERT_ID();

-- Seat-class ticket_items - 2 per trip (soft seat cheaper, 4-berth sleeper pricier)
INSERT INTO `vetautet`.`ticket_item`
    (`name`, `description`, `stock_initial`, `stock_available`, `is_stock_prepared`,
     `price_original`, `price_flash`, `sale_start_time`, `sale_end_time`, `status`,
     `activity_id`, `trip_id`, `seat_class`)
VALUES
    ('SE4 SGN-HAN - Ghế ngồi mềm',        'Ghế ngồi mềm điều hòa, chuyến SE4 Sài Gòn - Hà Nội',        30, 30, 0,  950000,  850000, '2026-01-01 00:00:00', '2026-11-27 19:30:00', 1, @train_activity_id, @trip_se4,  'Ghế ngồi mềm'),
    ('SE4 SGN-HAN - Giường nằm khoang 4', 'Giường nằm khoang 4 điều hòa, chuyến SE4 Sài Gòn - Hà Nội', 20, 20, 0, 1550000, 1400000, '2026-01-01 00:00:00', '2026-11-27 19:30:00', 1, @train_activity_id, @trip_se4,  'Giường nằm khoang 4'),

    ('SE8 SGN-HAN - Ghế ngồi mềm',        'Ghế ngồi mềm điều hòa, chuyến SE8 Sài Gòn - Hà Nội',        30, 30, 0,  950000,  850000, '2026-01-01 00:00:00', '2026-11-28 06:00:00', 1, @train_activity_id, @trip_se8,  'Ghế ngồi mềm'),
    ('SE8 SGN-HAN - Giường nằm khoang 4', 'Giường nằm khoang 4 điều hòa, chuyến SE8 Sài Gòn - Hà Nội', 20, 20, 0, 1550000, 1400000, '2026-01-01 00:00:00', '2026-11-28 06:00:00', 1, @train_activity_id, @trip_se8,  'Giường nằm khoang 4'),

    ('SE6 SGN-HAN - Ghế ngồi mềm',        'Ghế ngồi mềm điều hòa, chuyến SE6 Sài Gòn - Hà Nội',        30, 30, 0,  980000,  880000, '2026-01-01 00:00:00', '2026-11-30 15:30:00', 1, @train_activity_id, @trip_se6,  'Ghế ngồi mềm'),
    ('SE6 SGN-HAN - Giường nằm khoang 4', 'Giường nằm khoang 4 điều hòa, chuyến SE6 Sài Gòn - Hà Nội', 20, 20, 0, 1600000, 1450000, '2026-01-01 00:00:00', '2026-11-30 15:30:00', 1, @train_activity_id, @trip_se6,  'Giường nằm khoang 4'),

    ('SNT1 SGN-NTR - Ghế ngồi mềm',        'Ghế ngồi mềm điều hòa, chuyến SNT1 Sài Gòn - Nha Trang',        30, 30, 0, 350000, 300000, '2026-01-01 00:00:00', '2026-11-27 20:00:00', 1, @train_activity_id, @trip_snt1, 'Ghế ngồi mềm'),
    ('SNT1 SGN-NTR - Giường nằm khoang 4', 'Giường nằm khoang 4 điều hòa, chuyến SNT1 Sài Gòn - Nha Trang', 20, 20, 0, 650000, 580000, '2026-01-01 00:00:00', '2026-11-27 20:00:00', 1, @train_activity_id, @trip_snt1, 'Giường nằm khoang 4'),

    ('SNT2 SGN-NTR - Ghế ngồi mềm',        'Ghế ngồi mềm điều hòa, chuyến SNT2 Sài Gòn - Nha Trang',        30, 30, 0, 350000, 300000, '2026-01-01 00:00:00', '2026-11-28 08:00:00', 1, @train_activity_id, @trip_snt2, 'Ghế ngồi mềm'),
    ('SNT2 SGN-NTR - Giường nằm khoang 4', 'Giường nằm khoang 4 điều hòa, chuyến SNT2 Sài Gòn - Nha Trang', 20, 20, 0, 650000, 580000, '2026-01-01 00:00:00', '2026-11-28 08:00:00', 1, @train_activity_id, @trip_snt2, 'Giường nằm khoang 4'),

    ('SNT3 SGN-NTR - Ghế ngồi mềm',        'Ghế ngồi mềm điều hòa, chuyến SNT3 Sài Gòn - Nha Trang',        30, 30, 0, 370000, 320000, '2026-01-01 00:00:00', '2026-11-29 21:00:00', 1, @train_activity_id, @trip_snt3, 'Ghế ngồi mềm'),
    ('SNT3 SGN-NTR - Giường nằm khoang 4', 'Giường nằm khoang 4 điều hòa, chuyến SNT3 Sài Gòn - Nha Trang', 20, 20, 0, 670000, 600000, '2026-01-01 00:00:00', '2026-11-29 21:00:00', 1, @train_activity_id, @trip_snt3, 'Giường nằm khoang 4');

-- Individual seats - one `seat` row per unit of stock, status 0 = AVAILABLE. Generated with a
-- recursive CTE (MySQL 8) instead of 300 literal rows; A-prefixed for the soft-seat class,
-- B-prefixed for the sleeper class (reusing numbers across ticket_items is fine - the unique
-- key is (ticket_item_id, seat_number)).
INSERT INTO `vetautet`.`seat` (`ticket_item_id`, `seat_number`, `status`)
WITH RECURSIVE seq30 AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq30 WHERE n < 30
)
SELECT ti.id, CONCAT('A', seq30.n), 0
FROM `vetautet`.`ticket_item` ti
JOIN seq30
WHERE ti.seat_class = 'Ghế ngồi mềm'
  AND ti.trip_id IN (@trip_se4, @trip_se8, @trip_se6, @trip_snt1, @trip_snt2, @trip_snt3);

INSERT INTO `vetautet`.`seat` (`ticket_item_id`, `seat_number`, `status`)
WITH RECURSIVE seq20 AS (
    SELECT 1 AS n
    UNION ALL
    SELECT n + 1 FROM seq20 WHERE n < 20
)
SELECT ti.id, CONCAT('B', seq20.n), 0
FROM `vetautet`.`ticket_item` ti
JOIN seq20
WHERE ti.seat_class = 'Giường nằm khoang 4'
  AND ti.trip_id IN (@trip_se4, @trip_se8, @trip_se6, @trip_snt1, @trip_snt2, @trip_snt3);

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
