# Gateway benchmark (full user path)

Measures and checks the path a real user takes: HTTP -> NestJS gateway (JWT, validation, i18n)
-> gRPC -> Java order service -> Redis / MySQL / Kafka saga, plus the admin notification pipeline
(Java outbox -> Kafka `vetautet.order.events` -> pg-boss -> `admin_notification` -> pg_notify -> SSE). `../booking/` covers Java alone over HTTP.

```bash
node benchmark/gateway/gateway_load.mjs --users 1000 --orders-per-user 3 --stock 2000
```

Exit code 1 if any check fails; result in `benchmark/reports/gateway-<timestamp>/result.json`.
Node 18+ only, no npm packages.

## Run it locally (only the infrastructure in Docker)

1. Containers: `pre-event-mysql`, `pre-event-redis`, `pre-event-kafka`
   (`services/order-service/environment/docker-compose-dev.yml`) and `vetautet-mysql-auth`, `vetautet-postgres-notify`
   (`docker compose up -d mysql-auth postgres-notify` in the repo root).
2. Java with a short payment timeout so unpaid orders expire within the run:
   `java -jar vetautet-start/target/vetautet-start-1.0-SNAPSHOT.jar --vetautet.order.payment-timeout-minutes=1 --vetautet.payment.simulated-failure-rate=0.2`
3. NestJS built (`npx nest build`), from `apps/bff/`:
   `NODE_ENV=dev DB_PORT=3307 DB_LOGGING=false node dist/main`
   Production runs several instances (pm2 cluster, `ecosystem.config.cjs`); one process saturates
   around 300-600 req/s and starts refusing connections, so benchmark with several when you want
   numbers comparable to production.

## Phases and checks

| Phase | Pass criteria |
|---|---|
| Setup | Fresh ticket item (id >= 900000, description `benchmark`); N users registered |
| Idempotency | 50 users x 5 identical requests at once -> exactly one order each |
| Booking flood | N users arrive within N x `--ramp-ms` ms, `--orders-per-user` bookings each: accepted == stock exactly, every order number unique, MySQL rows == accepted (no ghost/lost orders), Redis stock consistent |
| Payment | 60% of orders pay at once: all accepted; paying another user's order is rejected |
| Admin notifications | exactly one `admin_notification` row per placed order and per payment |
| Lifecycle notifications | after settlement, exactly one `ORDER_PAID` / `ORDER_CANCELLED` / `ORDER_EXPIRED` per order that ended that way |
| Settlement | paid -> COMPLETED/CANCELLED, unpaid -> EXPIRED; one payment per order; captured == completed; MySQL and Redis stock == initial - completed |

The client retries once a request that died on a reused keep-alive socket (Node's documented
ECONNRESET race when the server closes an idle socket); both endpoints are idempotent.
