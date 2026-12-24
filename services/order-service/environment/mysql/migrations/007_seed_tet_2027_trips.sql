-- Demo trips for Tet 2027 (the first day of the year is 6 February): every day from 28 January to 14 February,
-- both ways between Sai Gon and Ha Noi / Nha Trang. The first seed only covered November 2026.
-- Data only, safe to re-run: trips, seat classes and seats that already exist are left alone.
USE `vetautet`;
-- The tables use this collation; the connection default differs between MySQL servers (RDS: utf8mb4_0900_ai_ci).
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;

SET @train_activity_id = (SELECT MIN(id) FROM `ticket` WHERE `name` = 'Bán Vé Tàu Hỏa Thường Xuyên');

INSERT IGNORE INTO `route` (`origin_station_id`, `destination_station_id`, `distance_km`)
SELECT o.id, d.id, r.km
FROM (SELECT 'SGN' AS o, 'HAN' AS d, 1726 AS km UNION ALL SELECT 'HAN', 'SGN', 1726
      UNION ALL SELECT 'SGN', 'NTR', 411 UNION ALL SELECT 'NTR', 'SGN', 411) r
JOIN `station` o ON o.code = r.o
JOIN `station` d ON d.code = r.d;

DROP TEMPORARY TABLE IF EXISTS `tet_trip`;
CREATE TEMPORARY TABLE `tet_trip` AS
WITH RECURSIVE days AS (
    SELECT DATE('2027-01-28') AS day
    UNION ALL
    SELECT day + INTERVAL 1 DAY FROM days WHERE day < '2027-02-14'
), trains AS (
    SELECT 'SE8' AS train, 'SGN' AS o, 'HAN' AS d, '06:00:00' AS dep, 34 AS hours, 950000 AS seat, 1550000 AS berth
    UNION ALL SELECT 'SE4',  'SGN', 'HAN', '19:30:00', 34, 980000, 1600000
    UNION ALL SELECT 'SE7',  'HAN', 'SGN', '06:00:00', 34, 950000, 1550000
    UNION ALL SELECT 'SE3',  'HAN', 'SGN', '19:30:00', 34, 980000, 1600000
    UNION ALL SELECT 'SNT2', 'SGN', 'NTR', '20:00:00', 9,  350000, 650000
    UNION ALL SELECT 'SNT1', 'NTR', 'SGN', '20:00:00', 9,  350000, 650000
)
SELECT r.id AS route_id, t.train, t.o, t.d, os.name AS o_name, ds.name AS d_name, t.seat, t.berth,
       TIMESTAMP(days.day, t.dep) AS departure, TIMESTAMP(days.day, t.dep) + INTERVAL t.hours HOUR AS arrival
FROM days
JOIN trains t
JOIN `station` os ON os.code = t.o
JOIN `station` ds ON ds.code = t.d
JOIN `route` r ON r.origin_station_id = os.id AND r.destination_station_id = ds.id;

INSERT INTO `train_trip` (`route_id`, `train_name`, `departure_time`, `arrival_time`, `status`)
SELECT n.route_id, n.train, n.departure, n.arrival, 1
FROM `tet_trip` n
WHERE NOT EXISTS (SELECT 1 FROM `train_trip` t
                  WHERE t.route_id = n.route_id AND t.train_name = n.train AND t.departure_time = n.departure);

INSERT INTO `ticket_item`
    (`name`, `description`, `stock_initial`, `stock_available`, `is_stock_prepared`, `price_original`, `price_flash`,
     `sale_start_time`, `sale_end_time`, `status`, `activity_id`, `trip_id`, `seat_class`)
SELECT CONCAT(n.train, ' ', n.o, '-', n.d, ' - ', c.seat_class),
       CONCAT(c.seat_class, ' điều hòa, chuyến ', n.train, ' ', n.o_name, ' - ', n.d_name),
       c.seats, c.seats, 0,
       IF(c.prefix = 'A', n.seat, n.berth), IF(c.prefix = 'A', n.seat, n.berth) * 0.9,
       '2026-01-01 00:00:00', n.departure, 1, @train_activity_id, t.id, c.seat_class
FROM `tet_trip` n
JOIN `train_trip` t ON t.route_id = n.route_id AND t.train_name = n.train AND t.departure_time = n.departure
JOIN (SELECT 'Ghế ngồi mềm' AS seat_class, 'A' AS prefix, 30 AS seats
      UNION ALL SELECT 'Giường nằm khoang 4', 'B', 20) c
WHERE NOT EXISTS (SELECT 1 FROM `ticket_item` ti WHERE ti.trip_id = t.id AND ti.seat_class = c.seat_class);

INSERT IGNORE INTO `seat` (`ticket_item_id`, `seat_number`, `status`)
WITH RECURSIVE seq AS (SELECT 1 AS n UNION ALL SELECT n + 1 FROM seq WHERE n < 30)
SELECT ti.id, CONCAT(IF(ti.seat_class = 'Ghế ngồi mềm', 'A', 'B'), seq.n), 0
FROM `tet_trip` n
JOIN `train_trip` t ON t.route_id = n.route_id AND t.train_name = n.train AND t.departure_time = n.departure
JOIN `ticket_item` ti ON ti.trip_id = t.id AND ti.seat_class IN ('Ghế ngồi mềm', 'Giường nằm khoang 4')
JOIN seq ON seq.n <= ti.stock_initial;

SELECT COUNT(DISTINCT t.id) AS trips, COUNT(DISTINCT ti.id) AS seat_classes, COUNT(s.id) AS seats
FROM `tet_trip` n
JOIN `train_trip` t ON t.route_id = n.route_id AND t.train_name = n.train AND t.departure_time = n.departure
LEFT JOIN `ticket_item` ti ON ti.trip_id = t.id
LEFT JOIN `seat` s ON s.ticket_item_id = ti.id;
DROP TEMPORARY TABLE `tet_trip`;
