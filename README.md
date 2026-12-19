# vetautet — Tet train-ticket platform (microservices)

Three independent repos, one orchestration folder:

```
vetautet/
  nestjs/   Auth/Authorization + API gateway (NestJS). Own git repo.
  java/     Order/ticket service - DDD + Saga/Kafka/Redis/MyBatis (Spring Boot). Own git repo.
  fe/       Customer + admin web UI (Next.js). Own git repo.
  proto/    Canonical .proto source (copied into nestjs/ and java/'s own trees for self-contained builds).
  docker-compose.yml (+ .dev/.test/.uat/.prod overrides)  Brings up the whole stack locally.
```

## Architecture

- **FE** talks only to **nestjs** over REST/JSON.
- **nestjs** is the only thing that holds user credentials/roles (its own `mysql-auth` database) and the only thing the FE ever authenticates against (JWT access + refresh tokens).
- **nestjs -> java** over **gRPC** (`proto/order.proto`): every ticket/order operation. nestjs resolves the real, JWT-verified `userId`/role and forwards it — java no longer has to trust a client-supplied `userId`.
- **java -> nestjs** over **gRPC** (`proto/auth.proto`): java calls back to confirm a user still exists/is active before committing a reservation (defense-in-depth; fails open if nestjs is briefly unreachable, since the real auth check already happened before the request reached java).
- Kafka/Redis/MySQL/Elasticsearch+Logstash+Kibana/Prometheus+Grafana were already set up inside `java/environment/`; the root `docker-compose.yml` reuses those exact configs. Both `nestjs` and `java` ship their logs to Logstash (TCP json_lines on 5044) so Kibana shows both. **Dozzle** (`http://localhost:9999`) gives live `docker logs` for every container without needing Kibana.

## Run it

```bash
cp .env.example .env            # JWT secret + admin token - change the defaults for anything beyond local testing
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

First boot takes a while (Maven + npm installs inside the build stages). Then:

| Service | URL |
|---|---|
| Frontend | http://localhost:3001 |
| NestJS API (gateway) | http://localhost:3002 (host 3000 was already taken by another process on this machine) |
| Java API (direct, bypasses auth - for debugging only) | http://localhost:1122 |
| Kibana | http://localhost:5601 |
| Dozzle (live container logs) | http://localhost:9999 |
| Grafana | http://localhost:3030 (admin/admin) |
| Prometheus | http://localhost:9090 |

## Test the end-to-end flow

1. Open http://localhost:3001/register, create an account.
2. Browse `/tickets`, buy one -> redirected to `/checkout/[orderNumber]` -> pay.
3. Watch the order go `CREATED` -> `PAYMENT_PROCESSING` -> `COMPLETED` (polls automatically).
4. To test the admin dashboard: promote your account to ADMIN —
   ```bash
   docker compose exec mysql-auth mysql -uroot -proot1234 vetautet_auth \
     -e "UPDATE jwt_user SET role='ADMIN' WHERE username='<your-username>';"
   ```
   Log out/in again (role is embedded in the JWT), then visit `/admin`.

## Admin real-time notifications (pg-boss + pg_notify + SSE)

```
POST /orders, /orders/:n/pay (nestjs) ──pg-boss send──► queue admin-notification.order-event   (postgres-notify)
                                                          │ worker: enrich via gRPC getOrder, retry w/ backoff, DLQ
                                                          ▼
                        INSERT admin_notification ──AFTER INSERT trigger──► pg_notify('admin_notification')
                                                                              │ LISTEN (every nestjs replica)
FE /admin (bell, toast, /admin/notifications) ◄── SSE GET /admin/notifications/stream ◄── RxJS Subject
```

- Code: `nestjs/src/notification/`, FE `fe/src/lib/sse-client.ts`, `fe/src/context/admin-notifications-context.tsx`, `fe/src/components/admin/`.
- Postgres runs as `postgres-notify` (host port 5433); nestjs reads `NOTIFY_DATABASE_URL`. If it's down, the gateway still boots and retries the pipeline in the background.
- The stream is consumed with `fetch` (not `EventSource`) so the JWT goes in the `Authorization` header; reconnects send `Last-Event-ID` and the server replays missed rows from the table.
- Read state is shared by all admins (one inbox), and is synced live between tabs/admins.
- REST: `GET /admin/notifications?limit&beforeId&unreadOnly`, `GET /admin/notifications/unread-count`, `PATCH /admin/notifications/:id/read`, `POST /admin/notifications/read-all` (all ADMIN-only).
- Quick manual test without placing an order:
  ```bash
  docker compose exec postgres-notify psql -U vetautet -d vetautet_notify -c \
    "INSERT INTO admin_notification (event_key,type,title,message) VALUES ('manual:'||now(),'ORDER_PLACED','Đơn hàng thử','Chỉ để test SSE');"
  ```

## i18n (Tiếng Việt / English)

- **Backend (nestjs)**: messages live in the `i18n_message` table (`msg_key`, `locale`, `value`) in `mysql-auth`. Defaults in `nestjs/src/i18n/i18n.seed.ts` are inserted on boot only when missing, so edits survive restarts. Served from an in-memory cache (reloaded every 60s and after edits).
  - Language per request: `?lang=en` > `X-Lang` > `Accept-Language` > `vi`.
  - Throw keys instead of sentences: `throw new NotFoundException('user.not_found')`, or `new AppException(HttpStatus.BAD_REQUEST, 'user.username_taken', { username })` for placeholders. The global `I18nExceptionFilter` returns `{ statusCode, error, code, message, errors? }` with `message` translated; `code` is the stable key.
  - Validation: add `V` to class-validator decorators (`@MinLength(8, V)`) → "Mật khẩu phải có ít nhất 8 ký tự" / "Password must be at least 8 characters" (field labels: `field.<name>`).
  - Java business failures (`failureCode`) map to `order.failure.<CODE>`; gRPC status codes map to `grpc.*`. Admin notifications are rendered per viewer from `notification.<TYPE>.*`.
  - Admin API/UI: `GET /admin/i18n/messages?q=`, `PUT /admin/i18n/messages/:key`, `POST /admin/i18n/reload` → page `/admin/i18n`.
- **Frontend**: typed dictionaries in `fe/src/i18n/messages/{vi,en}/<namespace>.ts` (vi is the source; en is typed against it so missing keys fail the build). `const { t } = useI18n(); t("auth.login.title")`. The VI/EN switch stores a cookie read by the root layout (no flash), and every API call sends `Accept-Language`.

## Environments

`docker compose -f docker-compose.yml -f docker-compose.<env>.yml up -d` for `dev` / `test` / `uat` / `prod`. Each app repo's `.github/workflows/ci-cd.yml` builds/tests on every push and PR; a push to `develop` deploys **dev+test**, `release/*` deploys **uat**, `main`/a `v*` tag deploys **prod** — by SSHing into a host that already has this repo checked out and running `docker compose pull/up` there. Until `DEPLOY_HOST`/`DEPLOY_USER`/`DEPLOY_SSH_KEY` secrets are set on a GitHub Environment, that step just skips (no deploy target exists yet).

## Known simplifications (documented on purpose, not oversights)

- `proto/*.proto` is duplicated into `nestjs/src/grpc/proto/` and `java/vetautet-controller/src/main/proto/` rather than shared via a registry — keep both copies in sync by hand when the contract changes.
- FE stores the refresh token in `localStorage`, not an httpOnly cookie — acceptable for this project's scope, not production-grade session handling.
- `uat`/`prod` set `DB_SYNCHRONIZE=false` for nestjs but this project has no TypeORM migrations yet — add them before relying on that in a real deployment (synchronize stays `true` for dev/test, where the DB is throwaway).
- The admin dashboard surfaces what the Java service already exposed (saga/stock inspection, partition maintenance) plus full user management in nestjs; it does not add a new "list all orders" admin query, since that would mean new persistence work in the Java domain beyond proxying existing capability.
