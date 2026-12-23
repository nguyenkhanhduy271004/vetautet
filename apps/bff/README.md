# BFF (NestJS)

The one backend that web and mobile call. REST/JSON and SSE outward, gRPC inward to `auth-service` (`proto/auth.proto`) and the order service (`proto/order.proto`).

- Owns: notifications, translations of API messages, the support chatbot (knowledge in `knowledge/`).
- Checks access tokens and roles itself; signing in and everything about accounts is `auth-service`.
- Passes on: stations, trips, seats, orders, promotions and back-office reports, with the verified user id and role.
- Screen-level endpoints save round trips, e.g. `GET /home` (stations and promotions in one answer).

## Run it locally

```bash
npm install
npx nest build && node dist/main     # settings come from .env.<NODE_ENV>, see .env.example
npm test
npm run lint
```

Admin pages need `VETAUTET_ADMIN_TOKEN` to be the same here, in `auth-service` and in the order service.
`src/grpc/proto/` is a copy of the repo's `proto/`; change all copies together.
