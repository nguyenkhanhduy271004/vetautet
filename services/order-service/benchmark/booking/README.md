# Booking-flow benchmark

One command that measures throughput **and** checks the booking flow stays correct under high
concurrency, then writes a report you can hand over.

```bash
./benchmark/booking/run.sh
```

Output: `benchmark/reports/<timestamp>/report.html` (plus `report.md`, the raw `e2e.json`, and the
JMeter dashboard in `jmeter/index.html`). Exit code is non-zero if any correctness check fails.

## Prerequisites

- Docker stack up (`./start.sh` brings up MySQL / Redis / Kafka).
- App running with a **short payment timeout** — otherwise the test waits 15 minutes for unpaid
  orders to expire — and a small payment failure rate so the compensation path is exercised:

  ```bash
  java -jar vetautet-start/target/vetautet-start-1.0-SNAPSHOT.jar \
       --vetautet.order.payment-timeout-minutes=1 \
       --vetautet.payment.simulated-failure-rate=0.2
  ```

- Python 3 (standard library only), Java 17 (picked up from `mise` when available). JMeter 5.6.3 is
  already vendored in `benchmark/apache-jmeter-5.6.3`.

Each run creates three fresh ticket items (ids from 900000 up, description `benchmark`) and
deactivates the previous run's items; it never touches the real ticket classes. Fresh items and
random user ids keep runs independent: orders left over from an earlier run still expire and return
stock, but only to their own item.

JMeter threads keep their connection alive across iterations. On Windows, creating a new TCP
connection per request exhausts ephemeral ports (`java.net.BindException`) within seconds at a few
hundred threads, and the ports stay in `TIME_WAIT` for minutes afterwards — wait for
`netstat -an | grep -c TIME_WAIT` to drop before re-running if you hit that.

## What it runs

| Part | What | Pass criteria |
|---|---|---|
| JMeter throughput | `threads × loops` `POST /api/orders` from distinct users against `--jmeter-stock` tickets | No errors; orders accepted ≤ stock (no oversell). Reports req/s and p50/p95/p99 |
| Idempotency | Same user + same `idempotencyKey`, 30 concurrent requests | Exactly 1 order |
| Per-user cap | One user, 15 bookings concurrently (cap 10) | Exactly 10 accepted |
| Sell-out flood | `--flood-users` users race for the remaining stock | Accepted == stock exactly, Redis stock 0, no HTTP errors |
| Payment | 60% of orders `/pay` concurrently, 20 of them 10× duplicate, 1 wrong owner | One payment per order, wrong owner rejected |
| Settlement | Saga runs; unpaid orders hit the payment timeout | All orders terminal; unpaid → `EXPIRED`; captured == completed; MySQL and Redis stock == initial − completed |
| Pay vs. expire race | `/pay` fired exactly at the deadline | No order both `EXPIRED` and charged; stock consistent |
| Messaging | Transactional outbox | Every row `SENT`, none `NEW` / `DEAD` |

## Options

```
--base-url URL          default http://localhost:1122
--jmeter-threads N      default 200
--jmeter-loops N        default 25
--jmeter-stock N        default 2000
--flood-users N         default 1500
--e2e-stock N           default 300
--race-stock N          default 50
--threads N             client threads for the e2e test, default 200
--skip-jmeter
```

Numbers depend on the machine: a laptop running the app, MySQL, Redis, Kafka and the load
generator together is not representative of production capacity. Compare runs on the same machine.
