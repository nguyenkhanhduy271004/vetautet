# vetautet — Tet train ticket platform

DDD layering, a Kafka orchestration saga, MyBatis persistence with monthly table partitioning,
and Redis as the authority for stock on the hot path.

---

## 1. Modules

| Module                    | Responsibility                                                             |
|---------------------------|----------------------------------------------------------------------------|
| `vetautet-domain`         | Entities, enums, value objects, repository **ports**, domain services. Plain POJOs — no ORM. |
| `vetautet-infrastructure` | MyBatis mappers, Redis, Kafka, partition management, gateway adapters.      |
| `vetautet-application`    | Use cases, saga orchestrator and step workers, outbox, scheduled jobs.      |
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
 │ 3. Order + saga + outbox  (one MySQL tx)       │
 └────────────────────────────────────────────────┘
      │  returns an order number immediately
      ▼
 OutboxDispatcher ──▶ Kafka
      │
      ▼
 PAYMENT ──▶ INVENTORY ──▶ SHIPPING ──▶ COMPLETED
      │           │            │
      └───────────┴────────────┴──▶ on failure: compensate in reverse,
                                     then cancel the order and return the Redis stock
```

**Why stock is reserved before the order is written.** The other order would create a row for
every hopeful buyer and only then discover the train is full — millions of doomed rows and a
compensation storm. Reserving first means requests arriving after sell-out are rejected by one
Redis call and never touch MySQL.

**Why the response is asynchronous.** `accepted: true` means the seat is held and the order is
recorded — not that the ticket is issued. The client polls `GET /api/orders/{orderNumber}` until
`COMPLETED` or `CANCELLED`. That is the trade the design makes: the booking request stays fast
under extreme load, and the answer arrives in two parts.

### Orchestration, not choreography

One component — `OrderSagaOrchestrator` — owns the sequence. With choreography, each service
listens for the previous one's event and the overall flow exists only as tribal knowledge spread
across four codebases; compensation order in particular becomes very hard to reason about. Here
both the forward order and its reverse are written down in one file.

---

## 3. Race conditions, and what stops each one

| Race                                                    | Guard                                                                                   |
|---------------------------------------------------------|-----------------------------------------------------------------------------------------|
| Two buyers take the last seat                            | Redis Lua: check + decrement in one atomic script (`StockLuaScripts.RESERVE_STOCK`)      |
| One user opens 10 tabs and buys past the cap             | The per-user quota is checked **inside the same Lua script**, so there is no gap         |
| Client retries a booking after a timeout                 | Redis `SET NX` latch, plus `UNIQUE(user_id, idempotency_key)` in the monthly order table |
| Kafka redelivers a saga message                          | `UNIQUE(saga_step_log.message_id)` — the message is recognised and dropped               |
| Two replies both try to advance the same saga            | CAS on `saga_instance.version`; the loser gets 0 rows and stops                          |
| Two messages both try to move the same order's status    | CAS on the order status (`WHERE status = expected`)                                      |
| A step's work is repeated on redelivery                  | `INSERT IGNORE` on `UNIQUE(order_number)` in payment / inventory / shipping              |
| A compensation is replayed and inflates stock            | `SET NX` rollback marker in the release script; ledger only moves `RESERVED/CONFIRMED → RELEASED` once |
| DB stock goes negative                                   | `UPDATE ... WHERE stock_available >= quantity`                                           |
| Two orders claim the same physical seat                  | `UNIQUE(ticket_item_id, seat_number)`                                                    |
| Order committed but Kafka message lost (or the reverse)  | Transactional outbox — both in one transaction, a poller publishes                       |
| Several dispatcher pods fight over outbox rows           | `SELECT ... FOR UPDATE SKIP LOCKED`                                                      |
| Steps of one order processed out of order                | Kafka key = order number → one partition → ordered                                       |

Dedup alone would not be enough on its own: a stale reply from a step that was already retried
carries a *different* message id and would slip straight past it. That is why the version CAS is
there as well.

---

## 4. Monthly partitioning

Only orders and order details are split per month:

```
ticket_order_202603, ticket_order_202604, ...
ticket_order_details_202603, ticket_order_details_202604, ...
```

Everything else is a single table — `payment_transaction`, `inventory_reservation`,
`shipping_order`, `saga_instance`, `saga_step_log`, `outbox_message`.

**Why only those two.** They are the only tables that grow without bound (tens of millions of rows
by the end of a Tet season) and the only ones under heavy write pressure during a sale. The rest
are one row per order. Keeping them whole also keeps two guarantees global rather than scoped to a
month: `UNIQUE(saga_step_log.message_id)`, which is what makes Kafka redelivery safe, and
`UNIQUE(order_number)` in the other three.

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
| `ticket:buyer:{<id>}:<userId>`       | Per-user quota                                    |
| `ticket:rollback:{<id>}:<orderNo>`   | Compensation-once marker                          |
| `order:idem:<userId>:<key>`          | Idempotency latch                                 |
| `order:result:<userId>:<key>`        | Cached order number for retries                   |
| `PRO_TICKET:ITEM:<id>`               | Cached ticket detail (existing read path)         |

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
POST /api/orders                    place an order (saga)
GET  /api/orders/{orderNumber}      order + payment + shipping + saga status
GET  /api/orders/user/{userId}      recent orders, ?months=3&limit=20
GET  /api/admin/saga/{orderNumber}  saga inspection
GET  /api/admin/saga/stock/{id}     live Redis stock
POST /api/admin/saga/partitions/ensure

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
| `OutboxDispatcher`        | 200 ms      | Publish outbox rows to Kafka                       |
| `OutboxDispatcher` purge  | 10 min      | Delete already-sent rows                           |
| `WarmupDataBeforeEvent`   | startup + 1 min | Load stock into Redis (fills **missing** keys only) |
| `PartitionMaintenanceJob` | 02:00 daily | Create upcoming monthly tables                     |
| `SagaReconciliationJob`   | 5 min       | Log sagas stuck > 15 min                           |

`@EnableScheduling` is required, not optional — without it the app starts and then quietly never
publishes a saga message.

The warm-up deliberately does **not** overwrite a live counter. Once selling starts, Redis is ahead
of MySQL (it holds reservations the saga has not settled yet), so copying MySQL over it would hand
back tickets that are already spoken for.

`SagaReconciliationJob` reports rather than repairs, on purpose: automatically re-driving a saga
whose true state is unknown is how one stuck order becomes a double refund. Alert on its output.

---

## 9. Known gaps

1. **`decreaseStockLevel3Cas` does not actually do CAS at the DB level.** It delegates to
   `decreaseStockLevel2`, exactly as the JPA version did — preserved because the brief was to keep
   existing API behaviour. The correct statement already exists as
   `TicketDetailSqlMapper.decreaseStockLevel3Cas`; switching the call in
   `TicketDetailInfrasRepositoryImpl` is a one-line change.
2. **Stock can leak if the process dies between the Redis reservation and the DB commit.** The
   in-process failure path returns it, but a hard kill in that window cannot. `SagaReconciliationJob`
   surfaces the symptom; a stock-vs-orders reconciliation sweep would close it properly.
3. **`SagaAdminController` is unauthenticated.** Put it behind an internal route before exposing it.
4. **Payment and ticket issuance are simulated.** `SimulatedPaymentGateway` /
   `SimulatedTicketIssuerGateway` implement the domain ports; add a real bean and flip
   `vetautet.payment.gateway` / `vetautet.shipping.issuer` off `simulated`.
5. **Old `ticket_order_202502*` tables** from the previous schema are still present and unused.
