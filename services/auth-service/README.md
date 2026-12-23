# auth-service

Owns accounts, passwords, roles and refresh tokens (MySQL `vetautet_auth`). gRPC only, contract in `proto/auth.proto`; the browser and the app never reach it.

| Caller | Uses it for |
|---|---|
| `apps/bff` | register, sign in, refresh, sign out, profile, back-office account management |
| `services/order-service` | checking that a buyer still exists and is active before holding seats |

- Issues the access tokens (JWT). The BFF checks their signature itself with the same `JWT_ACCESS_SECRET`, so a request does not need a call here.
- Listing accounts and changing a role or lock need the `x-admin-token` metadata (`VETAUTET_ADMIN_TOKEN`).
- Errors carry a translation key such as `auth.invalid_credentials`; the BFF turns it into text.

```bash
npm install
npx nest build && node dist/main     # settings come from .env.<NODE_ENV>, see .env.example
npm test
```
