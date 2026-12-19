SET @d := 68;
CREATE TEMPORARY TABLE trip_map (old_id BIGINT, new_id BIGINT);
INSERT INTO train_trip (route_id, train_name, departure_time, arrival_time, status)
  SELECT route_id, train_name, departure_time + INTERVAL @d DAY, arrival_time + INTERVAL @d DAY, 1 FROM train_trip WHERE id BETWEEN 1 AND 6 ORDER BY id;
SET @first := LAST_INSERT_ID();
INSERT INTO trip_map SELECT id, @first + id - 1 FROM train_trip WHERE id BETWEEN 1 AND 6;
CREATE TEMPORARY TABLE item_map (old_id BIGINT, new_id BIGINT);
INSERT INTO ticket_item (name, description, stock_initial, stock_available, is_stock_prepared, price_original, price_flash, sale_start_time, sale_end_time, status, activity_id, trip_id, seat_class)
  SELECT CONCAT(ti.name, ' Tet'), ti.description, ti.stock_initial, ti.stock_initial, 0, ti.price_original, ti.price_flash, '2026-12-01 00:00:00', ti.sale_end_time + INTERVAL @d DAY, 1, ti.activity_id, m.new_id, ti.seat_class
  FROM ticket_item ti JOIN trip_map m ON m.old_id = ti.trip_id ORDER BY ti.id;
SET @fi := LAST_INSERT_ID();
SET @oi := (SELECT MIN(id) FROM ticket_item WHERE trip_id BETWEEN 1 AND 6);
INSERT INTO item_map SELECT id, @fi + (id - @oi) FROM ticket_item WHERE trip_id BETWEEN 1 AND 6;
INSERT INTO seat (ticket_item_id, seat_number, status) SELECT im.new_id, s.seat_number, 0 FROM seat s JOIN item_map im ON im.old_id = s.ticket_item_id;
SELECT t.id, t.train_name, t.departure_time, COUNT(DISTINCT ti.id) classes, COUNT(s.id) seats FROM train_trip t JOIN ticket_item ti ON ti.trip_id=t.id LEFT JOIN seat s ON s.ticket_item_id=ti.id WHERE t.id >= @first GROUP BY t.id;
