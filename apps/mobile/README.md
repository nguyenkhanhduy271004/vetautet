# vetautet — mobile (React Native / Expo)

Customer app for booking Tết train tickets. Talks only to the NestJS gateway (same REST API as `apps/web/`).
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

`react-native-qrcode-svg` / `react-native-svg` are in Expo Go, and so is `expo-camera` (ticket check), so no development build is needed. A browser only gives the camera to `https://` or `localhost`.

## Screens

| Route | Screen |
|---|---|
| `(tabs)/index` | Search: stations (by name, code or any of the 63 provinces, accent-insensitive, or on the map), price-calendar date picker, passengers, Tết countdown, flash-sale banner, popular routes, province map that finds the station nearest to a home province; remembers the last search |
| `trips/index` | Results: ±3-day fare strip, seat-class chips, filter sheet (sort, class, time of day, price), pull to refresh, infinite scroll; a day without trains offers the closest days that have some |
| `trips/[tripId]` | Train drawing to pick the coach (one per seat class), quantity (≤ stock, ≤ 10), live coach chart like the railway's own (zigzag seat numbers, berths by compartment and tier; see `lib/seat-layout.ts`) or "system picks"; seats taken meanwhile are dropped |
| `trips/[tripId]/passengers` | Recipient, passengers (name + CMND/CCCD/passport validation, no duplicates), delivery method, notes; passengers can be saved in the device keychain and filled in with one tap → `POST /orders` with an idempotency key |
| `checkout/[orderNumber]` | Hold countdown, payment method → `POST /orders/:n/pay`, saga progress polled every 3 s, success screen with one QR e-ticket per passenger, share; add the way back and pay both, exchange tickets, return all or some |
| `(tabs)/orders` | My orders: upcoming / past / cancelled, live progress, pay / track / view ticket / rebook |
| `(tabs)/assistant` | Support chatbot, no login needed: streamed answers about policies, trips and seats; signed-in users can also ask about their own orders. The last conversation is restored, separately for guests and each account |
| `(tabs)/account` | Profile, edit email (`PATCH /users/me`), language (Vietnamese / English), logout (revokes the refresh token) |
| `scan` | Ticket check for STAFF and ADMIN (opened from the account tab): camera QR scan, passenger and seat to compare with the ID, confirm boarding once |
| `login`, `register` | JWT auth; returns to where the user was going (e.g. booking) |

Auth: access + refresh tokens in SecureStore (localStorage on web), one shared refresh on 401, session dropped app-wide when refresh fails.

## Language

Every text is in `src/lib/messages.ts` as `{ vi, en }`; a missing translation is a compile error. Components use `t` from
`useI18n()`, other code uses `t` from `@/lib/i18n`. Vietnamese is the default, the choice is kept in AsyncStorage and sent as
`Accept-Language`. Station names and regions come from the API and stay Vietnamese.

## Province map

`src/lib/vietnam-map.ts` holds the 63 provinces as they were before the July 2025 merger. A new station needs an entry in
`STATION_PLACES` there to get a pin. The file, `stations.ts` and `seat-layout.ts` are copied in `apps/web/src/lib`, where their tests are.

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
