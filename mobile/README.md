# vetautet — mobile (React Native / Expo)

Customer app for booking Tết train tickets. Talks only to the NestJS gateway (same REST API as `fe/`).
UI follows the Figma file "Vé Tàu Tết — Mobile UI".

Stack: Expo SDK 58, Expo Router (routes in `src/app/`), TypeScript, `expo-secure-store` for tokens.

## Run

```bash
cd mobile
npm install
npx expo start          # then press a (Android), i (iOS) or w (web)
```

Backend: start the gateway from the repo root (`docker compose ... up`); it listens on host port **3002**.
The app resolves the API URL like this:

1. `EXPO_PUBLIC_API_URL` if set (see `.env.example`), e.g. `EXPO_PUBLIC_API_URL=http://192.168.1.10:3002`
2. otherwise the host Metro is served from, port 3002 (works for a phone on the same Wi-Fi and for emulators)
3. web: `http://localhost:3002`

`react-native-qrcode-svg` / `react-native-svg` are in Expo Go, so no development build is needed.

## Screens

| Route | Screen |
|---|---|
| `(tabs)/index` | Search: stations (searchable, accent-insensitive), price-calendar date picker, passengers, Tết countdown, flash-sale banner, popular routes; remembers the last search |
| `trips/index` | Results: ±3-day fare strip, seat-class chips, filter sheet (sort, class, time of day, price), pull to refresh, infinite scroll |
| `trips/[tripId]` | Seat class, quantity (≤ stock, ≤ 10), live seat map (2 + aisle + 2) or "system picks"; seats taken meanwhile are dropped |
| `trips/[tripId]/passengers` | Recipient, passengers (name + CMND/CCCD/passport validation, no duplicates), delivery method, notes → `POST /orders` with an idempotency key |
| `checkout/[orderNumber]` | Hold countdown, payment method → `POST /orders/:n/pay`, saga progress polled every 3 s, success screen with one QR e-ticket per passenger, share |
| `(tabs)/orders` | My orders: upcoming / past / cancelled, live progress, pay / track / view ticket / rebook |
| `(tabs)/account` | Profile, edit email (`PATCH /users/me`), logout (revokes the refresh token) |
| `login`, `register` | JWT auth; returns to where the user was going (e.g. booking) |

Auth: access + refresh tokens in SecureStore (localStorage on web), one shared refresh on 401, session dropped app-wide when refresh fails.

## Checks

```bash
npm run typecheck
npx expo lint
npx expo-doctor
```

## Local test data

The dev database ships only six trips (27–30/11/2026). `scripts/seed-tet-trips.sql` copies them 68 days later
(03–06/02/2027) with their seat classes and seats, so there is something to book:

```bash
docker exec -i vetautet-java-mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" vetautet' < scripts/seed-tet-trips.sql
```

The java warm-up job loads the new stock and seats into Redis within a minute.
Station codes in that data: SGN, HAN, DAD, HUE, NTR.

Local test account (dev backend only): `mobile.tester` / `TetTest2027`.
