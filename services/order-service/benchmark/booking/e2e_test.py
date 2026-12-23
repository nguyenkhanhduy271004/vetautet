"""End-to-end correctness test of the booking flow under concurrency. Writes a JSON result file."""
import argparse
import json
import random
import statistics
import subprocess
import sys
import time
import urllib.error
import urllib.request
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

TERMINAL = {"COMPLETED", "CANCELLED", "EXPIRED", "FAILED"}

parser = argparse.ArgumentParser()
parser.add_argument("--base-url", default="http://localhost:1122")
parser.add_argument("--item", type=int, default=900)
parser.add_argument("--stock", type=int, default=300)
parser.add_argument("--race-item", type=int, default=901)
parser.add_argument("--race-stock", type=int, default=50)
parser.add_argument("--flood-users", type=int, default=1500)
parser.add_argument("--threads", type=int, default=200)
parser.add_argument("--pay-ratio", type=float, default=0.6)
parser.add_argument("--mysql-container", default="pre-event-mysql")
parser.add_argument("--mysql-password", default="root1234")
parser.add_argument("--redis-container", default="pre-event-redis")
parser.add_argument("--out", required=True)
args = parser.parse_args()

USER_BASE = random.randint(10_000, 99_999) * 100_000
phases = []
current = None


def phase(name, description):
    global current
    current = {"name": name, "description": description, "checks": [], "metrics": {}}
    phases.append(current)
    print(f"\n[{len(phases)}] {name}: {description}")


def check(ok, message):
    current["checks"].append({"ok": bool(ok), "message": message})
    print(("  PASS " if ok else "  FAIL ") + message)


def metric(key, value):
    current["metrics"][key] = value
    print(f"   {key}: {value}")


def http(method, path, body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(args.base_url + path, data=data, method=method,
                                 headers={"Content-Type": "application/json"})
    started = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            payload = json.loads(resp.read() or b"null")
            return resp.status, payload, (time.perf_counter() - started) * 1000
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(errors="replace")[:300], (time.perf_counter() - started) * 1000
    except Exception as e:
        return -1, repr(e), (time.perf_counter() - started) * 1000


def result_of(resp):
    status, body, _ = resp
    if status != 200 or not isinstance(body, dict):
        return {"http": status, "raw": body}
    return body.get("result") or {}


def latency(responses):
    values = sorted(r[2] for r in responses)
    if not values:
        return {}
    pick = lambda p: round(values[min(len(values) - 1, int(len(values) * p))], 1)
    return {"p50_ms": pick(0.50), "p95_ms": pick(0.95), "p99_ms": pick(0.99),
            "max_ms": round(values[-1], 1), "avg_ms": round(statistics.mean(values), 1)}


def sql(query):
    out = subprocess.run(["docker", "exec", args.mysql_container, "mysql", "-uroot",
                          f"-p{args.mysql_password}", "vetautet", "-N", "-B", "-e", query],
                         capture_output=True, text=True)
    return [line.split("\t") for line in out.stdout.strip().splitlines() if line]


def redis(*cmd):
    return subprocess.run(["docker", "exec", args.redis_container, "redis-cli", *cmd],
                          capture_output=True, text=True).stdout.strip()


def stock_key(item):
    return f"ticket:stock:item:{{{item}}}"


def place(user_id, item, key, qty=1):
    return http("POST", "/api/orders", {
        "userId": user_id, "ticketItemId": item, "quantity": qty, "idempotencyKey": key,
        "paymentMethod": "VNPAY", "deliveryMethod": "E_TICKET",
        "recipientName": "Benchmark", "recipientContact": "bench@example.com"})


def pay(order_number, user_id):
    return http("POST", f"/api/orders/{order_number}/pay", {"userId": user_id, "paymentMethod": "VNPAY"})


def order_status(order_number):
    return (result_of(http("GET", f"/api/orders/{order_number}")) or {}).get("status")


def parallel(fn, calls):
    with ThreadPoolExecutor(args.threads) as pool:
        return list(pool.map(lambda a: fn(*a), calls))


def code_of(r):
    return r.get("failureCode") or ("ACCEPTED" if r.get("accepted") else f"HTTP_{r.get('http')}")


def wait_terminal(orders, limit_s):
    deadline = time.time() + limit_s
    statuses = {}
    while time.time() < deadline:
        statuses = dict(zip(orders, parallel(order_status, [(o,) for o in orders])))
        if all(s in TERMINAL for s in statuses.values()):
            break
        time.sleep(3)
    return statuses


def seconds_until(deadline_iso):
    return (datetime.fromisoformat(deadline_iso) - datetime.now()).total_seconds()


started_at = datetime.now()
print(f"user id base {USER_BASE}")

phase("Preconditions", "app healthy and test stock loaded in Redis")
status, body, _ = http("GET", "/actuator/health")
check(status == 200 and isinstance(body, dict) and body.get("status") == "UP", "application health is UP")
check(redis("GET", stock_key(args.item)) == str(args.stock), f"Redis stock for item {args.item} is {args.stock}")
check(redis("GET", stock_key(args.race_item)) == str(args.race_stock), f"Redis stock for item {args.race_item} is {args.race_stock}")

phase("Idempotency", "one user sends the same booking 30 times concurrently")
idem_user = USER_BASE + 1
responses = parallel(place, [(idem_user, args.item, f"idem-{USER_BASE}")] * 30)
results = [result_of(r) for r in responses]
numbers = {r.get("orderNumber") for r in results if r.get("accepted")}
metric("responses", dict(Counter(code_of(r) for r in results)))
check(len(numbers) == 1, f"exactly one order created (got {len(numbers)})")
check(all(r.get("accepted") or r.get("failureCode") == "DUPLICATE_IN_PROGRESS" for r in results),
      "every duplicate is replayed or answered DUPLICATE_IN_PROGRESS")
accepted = [(idem_user, {"orderNumber": n}) for n in numbers]

phase("Per-user cap", "one user places 15 different bookings concurrently (cap = 10)")
cap_user = USER_BASE + 2
results = [result_of(r) for r in parallel(place, [(cap_user, args.item, f"cap-{USER_BASE}-{i}") for i in range(15)])]
cap_ok = [r for r in results if r.get("accepted")]
metric("responses", dict(Counter(code_of(r) for r in results)))
check(len(cap_ok) == 10, f"exactly 10 accepted (got {len(cap_ok)})")
accepted += [(cap_user, r) for r in cap_ok]

phase("Sell-out flood", f"{args.flood_users} distinct users race for the remaining stock")
users = [USER_BASE + 1000 + i for i in range(args.flood_users)]
t0 = time.perf_counter()
responses = parallel(place, [(u, args.item, f"flood-{USER_BASE}-{u}") for u in users])
elapsed = time.perf_counter() - t0
results = list(zip(users, (result_of(r) for r in responses)))
flood_ok = [(u, r) for u, r in results if r.get("accepted")]
codes = Counter(code_of(r) for _, r in results)
metric("responses", dict(codes))
metric("throughput_rps", round(len(results) / elapsed))
metric("latency", latency(responses))
accepted += flood_ok
check(len(accepted) == args.stock, f"accepted orders == stock {args.stock} (got {len(accepted)}): no oversell, no undersell")
check(redis("GET", stock_key(args.item)) == "0", "Redis stock is 0 after sell-out")
check(not any(c.startswith("HTTP_") for c in codes), "no HTTP / transport errors")
check(all(r.get("paymentDeadline") for _, r in flood_ok), "every accepted order returns a paymentDeadline")
owners = {r["orderNumber"]: u for u, r in accepted}
orders = list(owners)
scheduled = sum(1 for o in orders if redis("ZSCORE", "order:expire", o))
check(scheduled == len(orders), f"every order is scheduled in order:expire ({scheduled}/{len(orders)})")
max_deadline = max((r["paymentDeadline"] for _, r in flood_ok), default=None)

phase("Payment", f"{int(args.pay_ratio * 100)}% of orders pay concurrently; 20 get 10 duplicate /pay calls; 1 wrong owner")
to_pay = orders[: int(len(orders) * args.pay_ratio)]
unpaid = orders[len(to_pay):]
calls = [(o, owners[o]) for o in to_pay] + [(o, owners[o]) for o in to_pay[:20] for _ in range(9)]
responses = parallel(pay, calls)
results = [result_of(r) for r in responses]
metric("responses", dict(Counter(r.get("failureCode") or r.get("message") or code_of(r) for r in results)))
metric("latency", latency(responses))
check(all(r.get("accepted") for r in results), "every /pay call (incl. duplicates) accepted")
check(result_of(pay(unpaid[0], 1)).get("failureCode") == "ORDER_NOT_FOUND", "/pay by another user is rejected")

wait_s = max(0, seconds_until(max_deadline)) + 90 if max_deadline else 180
phase("Settlement", f"saga finishes paid orders, unpaid ones expire (waiting up to {int(wait_s)}s)")
statuses = wait_terminal(orders, wait_s)
metric("order_statuses", dict(Counter(statuses.values())))
check(all(s in TERMINAL for s in statuses.values()), "every order reached a terminal status")
check(all(statuses[o] == "EXPIRED" for o in unpaid), f"all {len(unpaid)} unpaid orders EXPIRED")
check(all(statuses[o] in ("COMPLETED", "CANCELLED") for o in to_pay), "every paid order COMPLETED or CANCELLED (declined)")
completed = [o for o in orders if statuses[o] == "COMPLETED"]
in_list = ",".join(f"'{o}'" for o in orders)
pay_rows = sql(f"SELECT order_number, COUNT(*), MAX(status) FROM payment_transaction WHERE order_number IN ({in_list}) GROUP BY order_number")
check(all(int(c) == 1 for _, c, _ in pay_rows), "at most one payment per order (no double charge)")
check(len(pay_rows) == len(to_pay), f"payments exist only for paid orders ({len(pay_rows)}/{len(to_pay)})")
check({o for o, _, s in pay_rows if s == "1"} == set(completed), "captured payments == completed orders")
check(not ({o for o, _, s in pay_rows if s in ("1", "3")} & set(unpaid)), "no expired order was charged")
sagas = dict(sql(f"SELECT status, COUNT(*) FROM saga_instance WHERE order_number IN ({in_list}) GROUP BY status"))
metric("saga_statuses", {({"1": "COMPLETED", "3": "COMPENSATED"}).get(k, k): int(v) for k, v in sagas.items()})
check(sum(int(v) for v in sagas.values()) == len(to_pay), "one saga per paid order, none for unpaid orders")
db_stock = int(sql(f"SELECT stock_available FROM ticket_item WHERE id={args.item}")[0][0])
redis_stock = int(redis("GET", stock_key(args.item)) or -1)
expected = args.stock - len(completed)
check(db_stock == expected, f"MySQL stock == {expected} (got {db_stock})")
check(redis_stock == expected, f"Redis stock == {expected} (got {redis_stock}): expired/cancelled tickets returned")
check(not [o for o in orders if redis("ZSCORE", "order:expire", o)], "no settled order left in order:expire")

phase("Pay vs. expire race", f"{args.race_stock} orders; 3 /pay calls each, fired between 1s before and 1.5s after the deadline")
race_users = [USER_BASE + 50_000 + i for i in range(args.race_stock)]
responses = parallel(place, [(u, args.race_item, f"race-{USER_BASE}-{u}") for u in race_users])
race_ok = [(u, r) for u, r in zip(race_users, (result_of(x) for x in responses)) if r.get("accepted")]
check(len(race_ok) == args.race_stock, f"all {args.race_stock} race orders placed")
race_owners = {r["orderNumber"]: u for u, r in race_ok}
rng = random.Random(USER_BASE)
fire_plan = [(time.time() + seconds_until(r["paymentDeadline"]) + rng.uniform(-1.0, 1.5), r["orderNumber"], u)
             for u, r in race_ok for _ in range(3)]


def pay_at(fire_at, order_number, user_id):
    time.sleep(max(0, fire_at - time.time()))
    return pay(order_number, user_id)


results = [result_of(r) for r in parallel(pay_at, fire_plan)]
metric("pay_responses", dict(Counter(r.get("failureCode") or r.get("message") for r in results)))
race_status = wait_terminal(list(race_owners), 150)
metric("order_statuses", dict(Counter(race_status.values())))
check(all(s in TERMINAL for s in race_status.values()), "every race order terminal")
race_list = ",".join(f"'{o}'" for o in race_owners) or "''"
expired = {o for o, s in race_status.items() if s == "EXPIRED"}
charged = {r[0] for r in sql(f"SELECT order_number FROM payment_transaction WHERE order_number IN ({race_list}) AND status IN (1,3)")}
check(not (expired & charged), f"no order both EXPIRED and charged ({len(expired & charged)})")
race_completed = sum(1 for s in race_status.values() if s == "COMPLETED")
r_db = int(sql(f"SELECT stock_available FROM ticket_item WHERE id={args.race_item}")[0][0])
r_redis = int(redis("GET", stock_key(args.race_item)) or -1)
check(r_db == r_redis == args.race_stock - race_completed,
      f"stock consistent: MySQL {r_db}, Redis {r_redis}, expected {args.race_stock - race_completed}")

phase("Messaging", "transactional outbox fully drained")
outbox = dict(sql(f"SELECT status, COUNT(*) FROM outbox_message WHERE aggregate_id IN ({in_list},{race_list}) GROUP BY status"))
metric("outbox_rows", {({"0": "NEW", "1": "SENT", "2": "DEAD"}).get(k, k): int(v) for k, v in outbox.items()})
check(set(outbox) <= {"1"}, "every outbox row SENT (no NEW / DEAD)")

failed = [c["message"] for p in phases for c in p["checks"] if not c["ok"]]
summary = {
    "started_at": started_at.isoformat(timespec="seconds"),
    "finished_at": datetime.now().isoformat(timespec="seconds"),
    "base_url": args.base_url,
    "parameters": {k: v for k, v in vars(args).items() if k not in ("out", "mysql_password")},
    "passed": not failed,
    "checks_total": sum(len(p["checks"]) for p in phases),
    "checks_failed": len(failed),
    "phases": phases,
}
with open(args.out, "w", encoding="utf-8") as f:
    json.dump(summary, f, ensure_ascii=False, indent=2)
print("\n" + ("ALL CHECKS PASSED" if not failed else f"{len(failed)} CHECK(S) FAILED:\n - " + "\n - ".join(failed)))
sys.exit(0 if not failed else 1)
