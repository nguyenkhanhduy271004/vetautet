// Load + correctness test of the full user path: HTTP -> NestJS gateway (JWT, validation, i18n)
// -> gRPC -> Java order service -> Redis/MySQL/Kafka saga, plus the admin notification pipeline
// (Java outbox -> Kafka vetautet.order.events -> pg-boss -> admin_notification -> pg_notify).
//
// Needs: Java app on :1122 (short payment timeout, see ../booking/README.md), NestJS on :3000,
// the docker containers pre-event-mysql, pre-event-redis and vetautet-postgres-notify.
//
//   node benchmark/gateway/gateway_load.mjs --users 1000 --orders-per-user 3 --stock 2000
//
// Exit code 1 if any correctness check fails. Writes benchmark/reports/gateway-<ts>/result.json.
import http from 'node:http';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';

const opts = {
  gateway: 'http://localhost:3000',
  users: 1000,
  ordersPerUser: 3,
  stock: 2000,
  dupUsers: 50,
  payRatio: 0.6,
  registerConcurrency: 50,
  // Users arrive spread over users*rampMs ms. All TCP handshakes in the same instant overflow the
  // listen backlog (capped near 200 on Windows client editions) and fail with ECONNREFUSED before
  // NestJS sees them - a load-generator artefact, not something real users do.
  rampMs: 1,
  mysqlContainer: 'pre-event-mysql',
  mysqlPassword: 'root1234',
  redisContainer: 'pre-event-redis',
  pgContainer: 'vetautet-postgres-notify',
};
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i += 2) {
  const key = argv[i].replace(/^--/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  if (!(key in opts)) throw new Error(`Unknown option ${argv[i]}`);
  opts[key] = typeof opts[key] === 'number' ? Number(argv[i + 1]) : argv[i + 1];
}

const TERMINAL = new Set(['COMPLETED', 'CANCELLED', 'EXPIRED', 'FAILED']);
const base = new URL(opts.gateway);
const agent = new http.Agent({ keepAlive: true, maxSockets: Math.max(opts.users, 100) });
const runTag = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
const report = { options: opts, runTag, phases: [] };
let current;
let failures = 0;

function phase(name, description) {
  current = { name, description, checks: [], metrics: {} };
  report.phases.push(current);
  console.log(`\n[${report.phases.length}] ${name}: ${description}`);
}
function check(ok, message) {
  current.checks.push({ ok: !!ok, message });
  if (!ok) failures++;
  console.log(`  ${ok ? 'PASS' : 'FAIL'} ${message}`);
}
function metric(key, value) {
  current.metrics[key] = value;
  console.log(`   ${key}: ${typeof value === 'object' ? JSON.stringify(value) : value}`);
}

// Node's documented keep-alive race: the server closes an idle socket (5s keepAliveTimeout) just as
// the agent reuses it, and the request dies with ECONNRESET before the server ever reads it. Retry
// that one case once; both endpoints under test are idempotent (idempotencyKey, /pay replay).
async function request(method, path, body, token) {
  const first = await send(method, path, body, token);
  return first.retryable ? send(method, path, body, token) : first;
}

function send(method, path, body, token) {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  const started = performance.now();
  return new Promise((resolve) => {
    const req = http.request(
      {
        host: base.hostname, port: base.port, path, method, agent, timeout: 30_000,
        headers: {
          'Content-Type': 'application/json',
          'Accept-Language': 'en',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
        },
      },
      (res) => {
        let data = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (data += chunk));
        res.on('end', () => {
          let json = null;
          try { json = data ? JSON.parse(data) : null; } catch { json = data; }
          resolve({ status: res.statusCode, body: json, ms: performance.now() - started });
        });
      },
    );
    req.on('timeout', () => req.destroy(new Error('client timeout')));
    req.on('error', (err) => resolve({
      status: -1, body: `${err.code ?? ''} ${err.message}`.trim(), ms: performance.now() - started,
      retryable: req.reusedSocket && (err.code === 'ECONNRESET' || err.message === 'socket hang up'),
    }));
    if (payload) req.write(payload);
    req.end();
  });
}

async function pool(items, concurrency, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  }));
  return out;
}

function latency(responses) {
  const v = responses.map((r) => r.ms).sort((a, b) => a - b);
  if (!v.length) return {};
  const pick = (p) => Math.round(v[Math.min(v.length - 1, Math.floor(v.length * p))]);
  return { p50_ms: pick(0.5), p95_ms: pick(0.95), p99_ms: pick(0.99), max_ms: Math.round(v.at(-1)) };
}
const tally = (values) => values.reduce((acc, v) => ((acc[v] = (acc[v] ?? 0) + 1), acc), {});
const codeOf = (r) => r.status !== 200 && r.status !== 201
  ? `HTTP_${r.status}`
  : r.body?.accepted ? 'ACCEPTED' : (r.body?.failureCode ?? 'UNKNOWN');

// Queries go through stdin: IN lists of thousands of order numbers overflow Windows' 32k command line.
const sql = (query) => execFileSync('docker', ['exec', '-i', opts.mysqlContainer, 'mysql', '-uroot',
  `-p${opts.mysqlPassword}`, 'vetautet', '-N', '-B'], { input: query, encoding: 'utf8', stdio: ['pipe', 'pipe', 'ignore'] })
  .trim().split('\n').filter(Boolean).map((line) => line.split('\t'));
const redis = (...cmd) => execFileSync('docker', ['exec', opts.redisContainer, 'redis-cli', ...cmd], { encoding: 'utf8' }).trim();
const pg = (query) => execFileSync('docker', ['exec', '-i', opts.pgContainer, 'psql', '-U', 'vetautet', '-d', 'vetautet_notify',
  '-At'], { input: query, encoding: 'utf8' }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const quoteList = (values) => values.map((v) => `'${v}'`).join(',');

function placeBody(item) {
  return {
    ticketItemId: item, quantity: 1, idempotencyKey: randomUUID(),
    paymentMethod: 'VNPAY', deliveryMethod: 'E_TICKET',
    recipientName: 'Gateway Bench', recipientContact: 'bench@example.com',
    passengers: [{ passengerName: 'Bench Passenger', passengerId: '0123456789' }],
  };
}

// ---------------------------------------------------------------------------------------------
phase('Setup', `fresh ticket item with ${opts.stock} tickets, ${opts.users} registered users`);
sql("UPDATE ticket_item SET status=0 WHERE description='benchmark' AND status=1");
const item = Number(sql('SELECT GREATEST(COALESCE(MAX(id), 0) + 1, 900000) FROM ticket_item')[0][0]);
sql(`INSERT INTO ticket_item (id, name, description, stock_initial, stock_available, price_original, price_flash,
       sale_start_time, sale_end_time, status, activity_id)
     VALUES (${item}, 'BENCH gateway ${runTag}', 'benchmark', ${opts.stock}, ${opts.stock}, 100000, 50000,
             NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), 1, 1)`);
redis('SET', `ticket:stock:item:{${item}}`, String(opts.stock));
metric('ticket_item', item);

const registerStarted = performance.now();
const registered = await pool([...Array(opts.users).keys()], opts.registerConcurrency, (i) =>
  request('POST', '/auth/register', { username: `gw${runTag}u${i}`, password: 'Bench12345' }));
const users = registered.filter((r) => r.status === 201 || r.status === 200).map((r) => r.body.accessToken);
metric('register', { ok: users.length, seconds: Math.round((performance.now() - registerStarted) / 100) / 10,
  ...latency(registered) });
check(users.length === opts.users, `all ${opts.users} users registered (got ${users.length})`);
if (users.length !== opts.users) { console.log(tally(registered.map(codeOf))); process.exit(1); }

// ---------------------------------------------------------------------------------------------
phase('Idempotency', `${opts.dupUsers} users each fire the same booking 5 times at once`);
const dupResponses = await Promise.all(users.slice(0, opts.dupUsers).map(async (token) => {
  const body = placeBody(item);
  return Promise.all(Array.from({ length: 5 }, () => request('POST', '/orders', body, token)));
}));
metric('responses', tally(dupResponses.flat().map(codeOf)));
const dupOrders = dupResponses.map((rs) => new Set(rs.filter((r) => r.body?.accepted).map((r) => r.body.orderNumber)));
check(dupOrders.every((s) => s.size === 1), 'every user got exactly one order for their 5 identical requests');
check(dupResponses.flat().every((r) => r.status === 200 || r.status === 201), 'no HTTP errors');

// ---------------------------------------------------------------------------------------------
const remaining = opts.stock - opts.dupUsers;
phase('Booking flood', `${opts.users} users at once, ${opts.ordersPerUser} bookings each, for the remaining ${remaining} tickets`);
const floodStarted = performance.now();
const flood = (await Promise.all(users.map(async (token, u) => {
  await sleep(u * opts.rampMs);
  const results = [];
  for (let k = 0; k < opts.ordersPerUser; k++) {
    results.push({ ...(await request('POST', '/orders', placeBody(item), token)), user: u });
  }
  return results;
}))).flat();
const floodSeconds = (performance.now() - floodStarted) / 1000;
metric('requests', flood.length);
metric('throughput_rps', Math.round(flood.length / floodSeconds));
metric('latency', latency(flood));
metric('responses', tally(flood.map(codeOf)));
const transportErrors = flood.filter((r) => r.status === -1 || r.status >= 500);
if (transportErrors.length) metric('error_samples', tally(transportErrors.map((r) => String(r.body?.message ?? r.body).slice(0, 80))));

const accepted = [
  ...dupOrders.map((s, u) => ({ orderNumber: [...s][0], user: u })).filter((o) => o.orderNumber),
  ...flood.filter((r) => r.body?.accepted).map((r) => ({ orderNumber: r.body.orderNumber, user: r.user })),
];
const demand = opts.users * opts.ordersPerUser;
const expected = Math.min(remaining, demand);
check(flood.every((r) => r.status === 200 || r.status === 201), 'no HTTP / transport errors');
check(accepted.length - opts.dupUsers === expected, `accepted == ${expected} (got ${accepted.length - opts.dupUsers}): no oversell, no undersell`);
check(new Set(accepted.map((o) => o.orderNumber)).size === accepted.length, 'every accepted order number is unique');
const table = `ticket_order_${new Date().toISOString().slice(0, 7).replace('-', '')}`;
const dbOrders = Number(sql(`SELECT COUNT(*) FROM ${table} WHERE ticket_item_id=${item}`)[0][0]);
check(dbOrders === accepted.length, `MySQL holds exactly the accepted orders (${dbOrders}/${accepted.length}): no ghost or lost orders`);
const redisAfter = Number(redis('GET', `ticket:stock:item:{${item}}`));
check(redisAfter === opts.stock - accepted.length, `Redis stock == ${opts.stock - accepted.length} (got ${redisAfter})`);

// ---------------------------------------------------------------------------------------------
if (accepted.length < 2) {
  console.log('\nNothing (or almost nothing) was booked - fix the errors above first.');
  process.exit(1);
}
const toPay = accepted.filter((_, i) => i % 10 < opts.payRatio * 10);
const unpaid = accepted.filter((_, i) => !(i % 10 < opts.payRatio * 10));
phase('Payment', `${toPay.length} orders pay at once through the gateway; 1 user tries to pay someone else's order`);
const payStarted = performance.now();
const payRamp = (opts.users * opts.rampMs) / toPay.length;
const payResponses = await Promise.all(toPay.map(async (o, i) => {
  await sleep(i * payRamp);
  return request('POST', `/orders/${o.orderNumber}/pay`, { paymentMethod: 'VNPAY' }, users[o.user]);
}));
metric('throughput_rps', Math.round(toPay.length / ((performance.now() - payStarted) / 1000)));
metric('latency', latency(payResponses));
metric('responses', tally(payResponses.map(codeOf)));
const payErrors = payResponses.filter((r) => !r.body?.accepted);
if (payErrors.length) metric('error_samples', tally(payErrors.map((r) => String(r.body?.message ?? r.body).slice(0, 80))));
check(payResponses.every((r) => r.body?.accepted), 'every /pay accepted');
const stranger = await request('POST', `/orders/${unpaid[0].orderNumber}/pay`, { paymentMethod: 'VNPAY' },
  users[(unpaid[0].user + 1) % users.length]);
check(stranger.body?.failureCode === 'ORDER_NOT_FOUND', "paying another user's order is rejected");

// ---------------------------------------------------------------------------------------------
phase('Admin notifications', 'Java outbox -> Kafka -> pg-boss -> admin_notification: one row per placed order and per payment');
const wanted = [...accepted.map((o) => `ORDER_PLACED:${o.orderNumber}`),
  ...toPay.map((o) => `ORDER_PAYMENT_SUBMITTED:${o.orderNumber}`)];
let notified = 0;
const notifyStarted = Date.now();
for (let tries = 0; tries < 60; tries++) {
  notified = Number(pg(`SELECT COUNT(*) FROM admin_notification WHERE event_key IN (${quoteList(wanted)})`));
  if (notified >= wanted.length) break;
  await sleep(2000);
}
metric('drain_seconds', Math.round((Date.now() - notifyStarted) / 1000));
check(notified === wanted.length, `notifications == ${wanted.length} (got ${notified}): none lost, none duplicated`);

// ---------------------------------------------------------------------------------------------
phase('Settlement', 'saga finishes paid orders, unpaid ones hit the payment timeout');
const all = accepted.map((o) => o.orderNumber);
let statuses = {};
const settleDeadline = Date.now() + 180_000;
while (Date.now() < settleDeadline) {
  const rs = await pool(accepted, 200, (o) => request('GET', `/orders/${o.orderNumber}`, undefined, users[o.user]));
  statuses = Object.fromEntries(rs.map((r, i) => [all[i], r.body?.status ?? `HTTP_${r.status}`]));
  if (Object.values(statuses).every((s) => TERMINAL.has(s))) break;
  await sleep(10_000);
}
metric('order_statuses', tally(Object.values(statuses)));
check(Object.values(statuses).every((s) => TERMINAL.has(s)), 'every order reached a terminal status');
check(unpaid.every((o) => statuses[o.orderNumber] === 'EXPIRED'), `all ${unpaid.length} unpaid orders EXPIRED`);
check(toPay.every((o) => ['COMPLETED', 'CANCELLED'].includes(statuses[o.orderNumber])), 'every paid order COMPLETED or CANCELLED (declined)');
const completed = all.filter((o) => statuses[o] === 'COMPLETED');
const payRows = sql(`SELECT order_number, COUNT(*), MAX(status) FROM payment_transaction WHERE order_number IN (${quoteList(all)}) GROUP BY order_number`);
check(payRows.every(([, c]) => c === '1'), 'at most one payment per order (no double charge)');
check(payRows.length === toPay.length, `payments exist only for paid orders (${payRows.length}/${toPay.length})`);
const captured = new Set(payRows.filter(([, , s]) => s === '1').map(([o]) => o));
check(captured.size === completed.length && completed.every((o) => captured.has(o)), 'captured payments == completed orders');
const dbStock = Number(sql(`SELECT stock_available FROM ticket_item WHERE id=${item}`)[0][0]);
const redisStock = Number(redis('GET', `ticket:stock:item:{${item}}`));
const stockExpected = opts.stock - completed.length;
check(dbStock === stockExpected, `MySQL stock == ${stockExpected} (got ${dbStock})`);
check(redisStock === stockExpected, `Redis stock == ${stockExpected} (got ${redisStock}): expired/cancelled tickets returned`);

// ---------------------------------------------------------------------------------------------
phase('Lifecycle notifications', 'every outcome Java decides (paid / cancelled / expired) reaches the admin exactly once');
const outcomeKeys = (type, status) => all.filter((o) => statuses[o] === status).map((o) => `${type}:${o}`);
const lifecycle = {
  ORDER_PAID: outcomeKeys('ORDER_PAID', 'COMPLETED'),
  ORDER_CANCELLED: outcomeKeys('ORDER_CANCELLED', 'CANCELLED'),
  ORDER_EXPIRED: outcomeKeys('ORDER_EXPIRED', 'EXPIRED'),
};
const countOf = (type) => Number(pg(`SELECT COUNT(*) FROM admin_notification WHERE type='${type}' AND data->>'orderNumber' IN (${quoteList(all)})`));
const matched = (keys) => (keys.length ? Number(pg(`SELECT COUNT(*) FROM admin_notification WHERE event_key IN (${quoteList(keys)})`)) : 0);
for (let tries = 0; tries < 30; tries++) {
  if (Object.entries(lifecycle).every(([, keys]) => matched(keys) === keys.length)) break;
  await sleep(1000);
}
for (const [type, keys] of Object.entries(lifecycle)) {
  const got = matched(keys);
  metric(type, `${got}/${keys.length}`);
  check(got === keys.length, `${type} for every such order (${got}/${keys.length})`);
}
// Paid-then-compensated orders legitimately get ORDER_PAID too, so PAID is checked as a lower bound only.
check(countOf('ORDER_CANCELLED') === lifecycle.ORDER_CANCELLED.length, 'no ORDER_CANCELLED for an order that was not cancelled');
check(countOf('ORDER_EXPIRED') === lifecycle.ORDER_EXPIRED.length, 'no ORDER_EXPIRED for an order that did not expire');
check(matched(outcomeKeys('ORDER_PAID', 'EXPIRED')) === 0, 'no ORDER_PAID for an expired order');

// ---------------------------------------------------------------------------------------------
const out = `benchmark/reports/gateway-${runTag}`;
mkdirSync(out, { recursive: true });
writeFileSync(`${out}/result.json`, JSON.stringify(report, null, 2));
console.log(failures ? `\n${failures} CHECK(S) FAILED` : '\nALL CHECKS PASSED', `- ${out}/result.json`);
agent.destroy();
process.exit(failures ? 1 : 0);
