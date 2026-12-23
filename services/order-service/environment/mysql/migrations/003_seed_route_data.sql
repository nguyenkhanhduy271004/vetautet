-- Seed data for the real route/schedule/seat catalog (station/route/train_trip/seat; see
-- ticket_init.sql section 1.3 for the tables and 002_route_schedule_seat.sql for the DDL).
-- Run once against the already-running dev database - 002 only created empty tables.
-- Not safe to re-run as-is (no ON DUPLICATE / idempotency guard): every INSERT below would
-- duplicate rows. The same statements are mirrored into ticket_init.sql section 5 so a fresh
-- install (new volume) gets this data too.
USE `vetautet`;

-- ---------------------------------------------------------------------------------------
-- One long-running "activity" ticket row for the continuous train-ticket catalog, since
-- ticket_item.activity_id is NOT NULL. Flash-sale events get their own dedicated ticket row
-- each (see section 5 above); every trip-linked ticket_item below just shares this one
-- perpetually-active parent instead - it is not itself a flash sale.
-- ---------------------------------------------------------------------------------------
INSERT INTO `vetautet`.`ticket` (`name`, `desc`, `start_time`, `end_time`, `status`)
VALUES ('Bán Vé Tàu Hỏa Thường Xuyên', 'Bán vé các chuyến tàu hỏa thực tế theo tuyến và giờ chạy', '2026-01-01 00:00:00', '2027-12-31 23:59:59', 1);
SET @train_activity_id = LAST_INSERT_ID();

-- ---------------------------------------------------------------------------------------
-- Stations
-- ---------------------------------------------------------------------------------------
INSERT INTO `vetautet`.`station` (`code`, `name`, `region`) VALUES
    ('SGN', 'Sài Gòn',   'Miền Nam'),
    ('HAN', 'Hà Nội',    'Miền Bắc'),
    ('DAD', 'Đà Nẵng',   'Miền Trung'),
    ('NTR', 'Nha Trang', 'Miền Trung'),
    ('HUE', 'Huế',       'Miền Trung');

SET @st_sgn = (SELECT id FROM `vetautet`.`station` WHERE code = 'SGN');
SET @st_han = (SELECT id FROM `vetautet`.`station` WHERE code = 'HAN');
SET @st_ntr = (SELECT id FROM `vetautet`.`station` WHERE code = 'NTR');

-- ---------------------------------------------------------------------------------------
-- Routes: SGN -> HAN (the classic Reunification Express run) and SGN -> NTR (short hop)
-- ---------------------------------------------------------------------------------------
INSERT INTO `vetautet`.`route` (`origin_station_id`, `destination_station_id`, `distance_km`)
VALUES (@st_sgn, @st_han, 1726);
SET @route_sgn_han = LAST_INSERT_ID();

INSERT INTO `vetautet`.`route` (`origin_station_id`, `destination_station_id`, `distance_km`)
VALUES (@st_sgn, @st_ntr, 411);
SET @route_sgn_ntr = LAST_INSERT_ID();

-- ---------------------------------------------------------------------------------------
-- Train trips - near-future departures relative to 2026-11-24 (today)
-- ---------------------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------------------
-- Seat-class ticket_items - 2 per trip (soft seat cheaper, 4-berth sleeper pricier)
-- ---------------------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------------------
-- Individual seats - one `seat` row per unit of stock, status 0 = AVAILABLE. Generated with a
-- recursive CTE (MySQL 8) instead of 300 literal rows; A-prefixed for the soft-seat class,
-- B-prefixed for the sleeper class (reusing numbers across ticket_items is fine - the unique
-- key is (ticket_item_id, seat_number)).
-- ---------------------------------------------------------------------------------------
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
