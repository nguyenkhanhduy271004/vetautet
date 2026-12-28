# vetautet — Tet train ticket platform

DDD layering, a Kafka orchestration saga, MyBatis persistence with monthly table partitioning,
and Redis as the authority for stock on the hot path.

---

## 1. Modules

| Module                    | Responsibility                                                             |
|---------------------------|----------------------------------------------------------------------------|
| `vetautet-domain`         | Entities, enums, value objects, repository **ports**, domain services. Plain POJOs — no ORM. |
| `vetautet-infrastructure` | MyBatis mappers, Redis, Kafka, partition management, gateway adapters.      |
| `vetautet-application`    | Use cases, saga coordinator and step workers, scheduled jobs.               |
| `vetautet-controller`     | HTTP endpoints.                                                            |
| `vetautet-start`          | Spring Boot entry point and configuration.                                 |

Renamed from `xxxx-*` / `com.xxxx` to `vetautet-*` / `com.vetautet` — the database was already
called `vetautet`, so the code now matches it.

---

## 2. The booking flow

```
POST /api/orders
      │
      │  synchronous, ~1 Redis call + 1 DB transaction
      ▼
 ┌────────────────────────────────────────────────┐
 │ 1. Idempotency latch      (Redis SET NX)       │
 │ 2. Reserve stock          (Redis Lua, atomic)  │
 │ 3. Order row, CREATED     (MySQL tx)           │
 │ 4. ZADD order:expire      (score = deadline)   │
 └────────────────────────────────────────────────┘
      │  returns order number + paymentDeadline (default 15 min)
      ▼
POST /api/orders/{orderNumber}/pay          ── or no payment before the deadline ──┐
      │  CAS CREATED → PAYMENT_PROCESSING                                           │
      │  + saga row + PAYMENT command in the outbox (one MySQL tx)                  ▼
      ▼                                                   CAS CREATED → EXPIRED, return Redis stock
 PAYMENT ──▶ INVENTORY ──▶ SHIPPING ──▶ COMPLETED
      │           │            │
      └───────────┴────────────┴──▶ on failure: compensate in reverse,
                                     then cancel the order and return the Redis stock
```

### Payment timeout

An order is created `CREATED` (awaiting payment) with its tickets already held in Redis. If the
buyer does not call `/pay` within `vetautet.order.payment-timeout-minutes`, it is expired and the
tickets go back on sale.

- **Schedule.** After the order commits, `ZADD order:expire <deadline-millis> <orderNumber>`.
- **Detect.** `OrderPaymentTimeoutWorker` runs every second: `ZRANGEBYSCORE order:expire -inf now
  LIMIT 0 500`, publishes each order number to `vetautet.order.payment-timeout` (keyed by order
  number), and only then `ZREM`s it. A failed send leaves the member in place for the next cycle;
  two instances polling the same member just publish a duplicate event.
- **Cancel.** `OrderPaymentTimeoutListener` → `OrderPaymentTimeoutService.expire`: CAS
  `CREATED → EXPIRED`, then return the stock with the same `RELEASE_STOCK` script the saga uses
  (`SET NX` marker per order, so it can only happen once). Duplicate events find the order already
  `EXPIRED` and the release is a no-op; an event that arrives early just reschedules.
- **Pay vs. expire race.** `/pay` moves `CREATED → PAYMENT_PROCESSING` with the same CAS, so the
  database decides: exactly one of "pay" and "expire" wins. `/pay` also refuses after the deadline
  even if the worker has not run yet.
- **Safety net.** `OrderPaymentTimeoutSafetyNetJob` scans MySQL every minute for `CREATED` orders
  older than the timeout + 1 minute (current and previous month tables, `idx_status`) and puts them
  back in the ZSET — covering a `ZADD` that failed after commit or a Redis failover that lost the set.
- **Payment details.** The delivery/payment fields from the booking request are kept in Redis
  (`order:ctx:{orderNumber}`, TTL = timeout + 10 min) until `/pay`; if lost, they are rebuilt from
  the order row and `/pay`'s `paymentMethod`.

**Why stock is reserved before the order is written.** The other order would create a row for
every hopeful buyer and only then discover the train is full — millions of doomed rows and a
compensation storm. Reserving first means requests arriving after sell-out are rejected by one
Redis call and never touch MySQL.

**Why the response is asynchronous.** `accepted: true` means the seat is held and the order is
recorded — not that the ticket is issued. After `/pay`, the client polls `GET /api/orders/{orderNumber}`
until `COMPLETED`, `CANCELLED` or `EXPIRED`. That is the trade the design makes: the booking request stays fast
under extreme load, and the answer arrives in two parts.

### Orchestration, not choreography

One component — `OrderSagaCoordinator` — owns the sequence. With choreography, each service
listens for the previous one's event and the overall flow exists only as tribal knowledge spread
across four codebases; compensation order in particular becomes very hard to reason about. Here
both the forward order and its reverse are written down in one file. Each step (`PaymentStepListener`,
`InventoryStepListener`, `ShippingStepListener`) is its own class, listening on its own Kafka topic,
and never calls another step directly — everything goes back through the coordinator via one shared
reply topic (`SagaEvent`, carrying either a forward command or a reply).

### Transactional outbox for saga commands

Every **command** the saga sends — the first `PAYMENT` command from `OrderTransactionalWriter` and
every forward/compensation command from `OrderSagaCoordinator` — is written to `outbox_message` by
`SagaEventPublisher.enqueue`, inside the same transaction as the DB change that caused it (order +
saga row, or the saga CAS + order status). `enqueue` uses `Propagation.MANDATORY`, so calling it
outside a transaction fails loudly instead of silently losing atomicity. `OrderSagaCoordinator.onReply`
is `@Transactional` for this reason.

`OutboxDispatcher` polls every `vetautet.outbox.dispatch-interval-ms` (200 ms), locks a batch with
`FOR UPDATE SKIP LOCKED` (so several instances share the work without blocking each other), sends
each row to Kafka keyed by order number, and marks it `SENT`. A failed send is retried up to
`max-retries`, then the row is marked `DEAD`. Sent rows are purged after `retention-hours`.

Delivery is **at-least-once**: a crash after the broker ack but before `markSent` republishes the
row. That is safe because:
- the step workers are idempotent (`INSERT IGNORE` on `UNIQUE(order_number)`, status checks before
  charging/refunding/issuing);
- the coordinator ignores a reply whose step/compensate flag does not match the saga's current
  step/status (a stale or duplicate reply), on top of the CAS on `saga_instance.version`.

**Replies** from the step workers are still sent straight to Kafka (`SagaEventPublisher.publish`).
If the send fails or the worker dies before it, the command is not acknowledged, Kafka redelivers
it, and the idempotent step returns the same result and replies again.

Not reintroduced: the `saga_step_log` per-message dedup journal — the guards above cover the same
cases for this flow.

---

## 3. Race conditions, and what stops each one

| Race                                                    | Guard                                                                                   |
|---------------------------------------------------------|-----------------------------------------------------------------------------------------|
| Two buyers take the last seat                            | Redis Lua: check + decrement in one atomic script (`StockLuaScripts.RESERVE_STOCK`)      |
| One user opens 10 tabs and buys past the cap             | The per-user quota is checked **inside the same Lua script**, so there is no gap         |
| Client retries a booking after a timeout                 | Redis `SET NX` latch, plus `UNIQUE(user_id, idempotency_key)` in the monthly order table |
| Two replies both try to advance the same saga            | CAS on `saga_instance.version`; the loser gets 0 rows and stops                          |
| Two messages both try to move the same order's status    | CAS on the order status (`WHERE status = expected`)                                      |
| A step's work is repeated on redelivery                  | `INSERT IGNORE` on `UNIQUE(order_number)` in payment / inventory / shipping — this guard lives in the domain services, not the saga layer, so it held even after the saga messaging was simplified |
| A compensation is replayed and inflates stock            | `SET NX` rollback marker in the release script; ledger only moves `RESERVED/CONFIRMED → RELEASED` once |
| DB stock goes negative                                   | `UPDATE ... WHERE stock_available >= quantity`                                           |
| Two orders claim the same physical seat                  | `PRIMARY KEY(ticket_item_id, seat_number)` of `seat_hold`, global across months; `uk_seat` within one month |
| More tickets sold at a promotion price than its limit   | `tickets_sold` checked and raised by one `UPDATE` in the transaction that saves the order; given back when the order closes |
| Steps of one order processed out of order                | Kafka key = order number → one partition → ordered                                       |
| Crash between the DB commit and the Kafka send           | Transactional outbox: the command row commits with the DB change; `OutboxDispatcher` sends it later |
| A duplicate/stale reply re-advances the saga             | Coordinator ignores replies whose step/compensate flag does not match the saga's current state |

---

## 4. Monthly partitioning

Only orders and order details are split per month:

```
ticket_order_202603, ticket_order_202604, ...
ticket_order_details_202603, ticket_order_details_202604, ...
```

Everything else is a single table — `payment_transaction`, `inventory_reservation`,
`shipping_order`, `saga_instance`, `outbox_message`. (`saga_step_log` still exists in the schema
from an earlier implementation but is unused by the application code.)

**Why only those two.** They are the only tables that grow without bound (tens of millions of rows
by the end of a Tet season) and the only ones under heavy write pressure during a sale. The rest
are one row per order. Keeping them whole also keeps `UNIQUE(order_number)` global rather than
scoped to a month, in `payment_transaction` / `inventory_reservation` / `shipping_order`.

**Routing.** The month is embedded in the order number itself — `ORD` + `yyyyMM` + 12 digits — so
`PartitionKey.fromOrderNumber(...)` resolves the table with no lookup. This also settles the edge
case of an order placed at 23:59 on the last day of a month and paid the next morning: the order
rows stay in the order's own month.

**Schema.** `ticket_order_template` and `ticket_order_details_template` are created by
`ticket_init.sql`. `MonthlyPartitionManager` clones months with `CREATE TABLE ... LIKE <template>`
at startup and nightly, keeping `vetautet.partition.lookahead-months` (default 3) months ahead.
Creating them ahead of time matters — otherwise the first order of a new month pays for DDL, and
every concurrent request piles up behind the same DDL lock at the worst possible moment.

**Retiring a month** is a DROP of those two tables after archiving. The per-order tables keep their
rows for those orders; purge them by joining on `order_number` if it ever matters — a plain DELETE
against a much smaller table.

**The cost, stated plainly.** Querying orders across months means visiting one table per month
(`findRecentOrdersOfUser` loops). The hot path — writing an order, reading one order — only ever
touches a single small table, which is the trade being made.

**SQL injection.** Table names are interpolated with `${table}`, which SQL requires. Safe because
that string can only come from `PartitionKey` (validated `^\d{6}$`) combined with a constant from
`TableNames` — no user input reaches it.

---

## 5. MyBatis (replacing Spring Data JPA)

Mapper interfaces live in `infrastructure/persistence/mapper`, statements in
`resources/mapper/*.xml`.

The hot path here is a handful of very specific statements — a conditional stock decrement, an
`INSERT IGNORE` leaning on a UNIQUE key, a CAS `UPDATE`. All three are things you write in SQL and
then fight an ORM to preserve. Dispatching one statement to a different physical table per month
is natural here and awkward under JPA, where the entity-to-table binding is fixed at startup.
Accepted in return: no dirty checking, no lazy loading, every query written by hand.

Behaviour of the existing `/ticket` and `/order` endpoints is unchanged — the SQL is a literal
translation of the previous JPQL.

---

## 6. Redis

| Key                                  | Purpose                                          |
|--------------------------------------|--------------------------------------------------|
| `ticket:stock:item:{<id>}`           | Live stock — the authority during a sale          |
| `ticket:seats:available:{<id>}`      | Free seats — the live stock of seat-numbered items |
| `ticket:seats:warmed:{<id>}`         | Seats were loaded (an empty set does not exist)   |
| `ticket:buyer:{<id>}:<userId>`       | Per-user quota                                    |
| `ticket:rollback:{<id>}:<orderNo>`   | Compensation-once marker                          |
| `ticket:holds:{<id>}`                | Reservations whose order is not known to be saved |
| `order:idem:<userId>:<key>`          | Idempotency latch                                 |
| `order:result:<userId>:<key>`        | Cached order number for retries                   |
| `PRO_TICKET:ITEM:V2:<id>`            | Cached ticket detail, 5 min (30 s when missing)   |

What changed and why:

- **Lua scripts are singleton beans.** `DefaultRedisScript` caches the script SHA1 so Spring sends
  `EVALSHA`; building a new one per request threw that away and shipped the whole script text on
  every order. This was on the hottest path in the system.
- **`StringRedisTemplate` for counters.** These are integers; going through Jackson costs
  serialisation on both ends and — more importantly — a JSON-quoted `"999"` is not a number
  Redis can `DECRBY`.
- **Hash tags `{...}` in keys.** Only the braced part is hashed to a slot, so a ticket's stock and
  quota keys always land on the same node. Without it, a Lua script touching both would be rejected
  the moment this runs on a Redis Cluster. Cheap now, expensive to retrofit.
- **One shared `ObjectMapper`** instead of `new ObjectMapper()` inside every cache read.
- **Pipelined warm-up** — one round trip instead of one per ticket class.
- **Connection pool 8 → 64**, command timeout 1s, bounded pool wait.

> **Note:** the stock key format now includes a hash tag, so any key written before this change
> (e.g. `ticket:stock:item:4`) is orphaned. Harmless, but you may want to delete the old ones.

---

## 7. Running it

```bash
cd environment
docker compose -f docker-compose-dev.yml up -d mysql redis kafka

cd ..
mvn clean package -DskipTests
java -jar vetautet-start/target/vetautet-start-1.0-SNAPSHOT.jar
```

MySQL, Redis and Kafka must be reachable. `ticket_init.sql` only runs on a **fresh** MySQL volume —
for an existing database, apply the template-table DDL from section 2 of that file by hand.

Running a second instance against the same broker (an IDE run beside a deployed one) needs its own
consumer groups, or the two join the same groups and each silently handles only half the sagas:

```bash
java -jar ... --server.port=1123 --vetautet.kafka.group-prefix=dev-local
```

### API

```
GET  /api/tickets                       ticket classes currently on sale
GET  /api/tickets/{ticketId}            one ticket class, with live Redis stock
POST /api/orders                        place an order (holds tickets, awaiting payment)
POST /api/orders/{orderNumber}/pay      pay before paymentDeadline - starts the saga; body {"userId", "paymentMethod"}
GET  /api/orders/{orderNumber}          order + payment + shipping + saga status
GET  /api/users/{userId}/orders         recent orders, ?months=3&limit=20
GET  /api/admin/saga/{orderNumber}      saga inspection (requires X-Admin-Token)
GET  /api/admin/saga/stock/{id}         live Redis stock (requires X-Admin-Token)
POST /api/admin/saga/partitions/ensure  (requires X-Admin-Token)

# unchanged from before:
GET  /ticket/{ticketId}/detail/{detailId}
GET  /order/{ticketId}/{quantity}/order
GET  /order/{ticketId}/{quantity}/cas
```

Example:

```bash
curl -X POST http://localhost:1122/api/orders -H "Content-Type: application/json" -d '{
  "userId": 1001, "ticketItemId": 3, "quantity": 2,
  "idempotencyKey": "unique-per-booking-attempt",
  "paymentMethod": "VNPAY", "deliveryMethod": "E_TICKET",
  "recipientName": "Nguyen Van A", "recipientContact": "a@example.com",
  "passengers": [
    {"passengerName":"Nguyen Van A","passengerId":"012345678","departureStation":"SGN",
     "arrivalStation":"HAN","departureTime":"2026-02-10T08:00:00","seatClass":"Economy","seatNumber":"B01"},
    {"passengerName":"Tran Thi B","passengerId":"087654321","departureStation":"SGN",
     "arrivalStation":"HAN","departureTime":"2026-02-10T08:00:00","seatClass":"Economy","seatNumber":"B02"}
  ]}'
```

The client must send the **same** `idempotencyKey` when retrying the same booking. A fresh key per
attempt defeats the mechanism and the customer ends up with two orders.

### Customer returns

`OrderCancellationService` reuses the compensation path. In one transaction `COMPLETED -> CANCELLED` (a CAS, so a
double click refunds once), the refund amount is fixed in `payment_transaction.refund_amount`, and the finished saga
is sent back to `SHIPPING / COMPENSATING` with `last_error = CUSTOMER_RETURN`. Unlike a failed saga, the order is
already closed, so the seats return to Redis after the `INVENTORY` step and do not wait for the refund. A refund the
provider keeps refusing ends in the dead letter topic and shows up under "needs attention" in the admin reports.

### Testing compensation

```bash
java -jar vetautet-start/target/vetautet-start-1.0-SNAPSHOT.jar \
     --vetautet.payment.simulated-failure-rate=1.0
```

Every payment declines, so the saga compensates: order → `CANCELLED`, Redis stock returned,
DB stock untouched (INVENTORY never ran).

---

## 8. Scheduled jobs

| Job                       | Cadence     | Purpose                                            |
|---------------------------|-------------|----------------------------------------------------|
| `WarmupDataBeforeEvent`   | startup + 1 min | Load stock into Redis (fills **missing** keys only) |
| `PartitionMaintenanceJob` | 02:00 daily | Create upcoming monthly tables                     |
| `SagaReconciliationJob`   | 5 min       | Log sagas stuck > 15 min                           |
| `OutboxDispatcher`        | 200 ms      | Send `outbox_message` rows to Kafka; purge sent rows every 10 min |
| `OrderPaymentTimeoutWorker` | 1 s       | Due members of `order:expire` → `vetautet.order.payment-timeout` |
| `TicketChangeJob`          | 3 s / 10 s  | Give seats of returned or exchanged tickets back to Redis; send their refunds |
| `TripOrderJob`             | 10 s / 5 min | Close and refund orders of cancelled trips; remind travellers 24 h before departure |
| `OrderPaymentTimeoutSafetyNetJob` | 1 min | Re-queue unpaid orders past the deadline that the ZSET missed |

The warm-up deliberately does **not** overwrite a live counter. Once selling starts, Redis is ahead
of MySQL (it holds reservations the saga has not settled yet), so copying MySQL over it would hand
back tickets that are already spoken for.

`SagaReconciliationJob` reports rather than repairs, on purpose: automatically re-driving a saga
whose true state is unknown is how one stuck order becomes a double refund. Alert on its output.

---

## 9. Known gaps

1. **Stock can leak if the process dies between the Redis reservation and the DB commit.** The
   in-process failure path returns it, but a hard kill in that window cannot. `SagaReconciliationJob`
   surfaces the symptom; a stock-vs-orders reconciliation sweep would close it properly.
2. **Payment and ticket issuance are simulated.** `SimulatedPaymentGateway` /
   `SimulatedTicketIssuerGateway` implement the domain ports; add a real bean and flip
   `vetautet.payment.gateway` / `vetautet.shipping.issuer` off `simulated`.
3. **Old `ticket_order_202502*` tables** from the previous schema are still present and unused.

Resolved since this list was first written:
`decreaseStockLevel3Cas` now calls the real CAS statement instead of delegating to
`decreaseStockLevel2`. `SagaAdminController` now requires the `X-Admin-Token` header to match
`vetautet.admin.token` (blank by default, which closes the route rather than leaving it open) —
see `AdminAuthInterceptor` in `vetautet-controller`.

## Module dependencies and ports

```
start ──► controller ──► application ──► domain ◄── infrastructure
  └──────────────────────────────────────────────────────┘ (composition root only)
```

- `application` and `controller` compile against `domain` only; neither can import an
  `infrastructure` class (the Maven dependency does not exist).
- Anything they need from Redis/Kafka/MyBatis/Redisson is a **port** in `domain`, implemented by
  an adapter in `infrastructure`:

| Port (domain) | Adapter (infrastructure) |
|---|---|
| `port.StockReservationPort` | `cache.redis.StockRedisRepository` |
| `port.IdempotencyPort` | `cache.redis.IdempotencyRedisRepository` |
| `port.PendingPaymentPort` | `cache.redis.PendingPaymentRedisRepository` |
| `port.MessagePublisherPort` | `messaging.kafka.SagaMessagePublisher` |
| `port.PartitionMaintenancePort` | `persistence.partition.MonthlyPartitionManager` |
| `port.DistributedLockPort` | `distributed.redisson.RedissonDistributedLockAdapter` |
| `port.ObjectCachePort` | `cache.redis.RedisObjectCacheAdapter` |
| `port.StockCounterPort` | `cache.redis.RedisStockCounterAdapter` |
| `repository.SeatRepository` | `persistence.repository.SeatInfrasRepositoryImpl` |
| `repository.TrainTripRepository` | `persistence.repository.TrainTripInfrasRepositoryImpl` |

- Topic/group names live in `domain.messaging.MessageTopics` because both the outbox writers
  (application) and `KafkaConfig` (infrastructure) need them.
- `application` still depends on `spring-kafka` for the `@KafkaListener` inbound adapters
  (saga steps/coordinator); moving those into their own adapter module is the next step.
