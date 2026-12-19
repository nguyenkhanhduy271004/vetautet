#!/usr/bin/env bash
# Booking-flow benchmark: JMeter throughput + end-to-end correctness under concurrency, merged into one report.
#
# Usage (from anywhere, app already running - see README.md for the recommended app flags):
#   ./benchmark/booking/run.sh
#   ./benchmark/booking/run.sh --jmeter-threads 300 --jmeter-loops 50 --jmeter-stock 5000
#   ./benchmark/booking/run.sh --skip-jmeter
set -uo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/../.."

BASE_URL="http://localhost:1122"
MYSQL_CONTAINER="pre-event-mysql"
MYSQL_PASSWORD="root1234"
REDIS_CONTAINER="pre-event-redis"
E2E_STOCK=300
RACE_STOCK=50
JM_STOCK=2000; JM_THREADS=200; JM_LOOPS=25
FLOOD_USERS=1500; THREADS=200
SKIP_JMETER=false
SKIP_E2E=false

while [ $# -gt 0 ]; do
  case "$1" in
    --base-url) BASE_URL=$2; shift 2 ;;
    --e2e-stock) E2E_STOCK=$2; shift 2 ;;
    --race-stock) RACE_STOCK=$2; shift 2 ;;
    --flood-users) FLOOD_USERS=$2; shift 2 ;;
    --threads) THREADS=$2; shift 2 ;;
    --jmeter-stock) JM_STOCK=$2; shift 2 ;;
    --jmeter-threads) JM_THREADS=$2; shift 2 ;;
    --jmeter-loops) JM_LOOPS=$2; shift 2 ;;
    --skip-jmeter) SKIP_JMETER=true; shift ;;
    --skip-e2e) SKIP_E2E=true; shift ;;
    *) echo "Unknown option $1" >&2; exit 2 ;;
  esac
done

PYTHON=""
for candidate in python3 python py; do
  if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c "import sys" >/dev/null 2>&1; then
    PYTHON=$candidate; break
  fi
done
[ -n "$PYTHON" ] || { echo "!! Python 3 not found" >&2; exit 1; }
if command -v mise >/dev/null 2>&1 && mise which java >/dev/null 2>&1; then JAVA=$(mise which java); else JAVA=java; fi
OUT="benchmark/reports/$(date +%Y%m%d-%H%M%S)"
mkdir -p "$OUT"

mysql() { docker exec "$MYSQL_CONTAINER" mysql -uroot "-p$MYSQL_PASSWORD" vetautet -N -B -e "$1" 2>/dev/null; }
redis() { docker exec "$REDIS_CONTAINER" redis-cli "$@"; }

health=$(curl -s --max-time 5 "$BASE_URL/actuator/health" || true)
if [[ "$health" != *'"status":"UP"'* ]]; then
  echo "!! App is not reachable at $BASE_URL. Start it first, e.g.:" >&2
  echo "   java -jar vetautet-start/target/vetautet-start-1.0-SNAPSHOT.jar \\" >&2
  echo "        --vetautet.order.payment-timeout-minutes=1 --vetautet.payment.simulated-failure-rate=0.2" >&2
  exit 1
fi

# Fresh items every run: orders from an earlier run still expire later and return stock to their own item.
prepare_item() {
  local id=$1 stock=$2 name=$3
  mysql "INSERT INTO ticket_item (id, name, description, stock_initial, stock_available, price_original, price_flash,
           sale_start_time, sale_end_time, status, activity_id)
         VALUES ($id, '$name', 'benchmark', $stock, $stock, 100000, 50000, NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), 1, 1)"
  redis SET "ticket:stock:item:{$id}" "$stock" >/dev/null
}
echo "==> Preparing benchmark ticket items"
mysql "UPDATE ticket_item SET status=0 WHERE description='benchmark' AND status=1"
NEXT_ID=$(mysql "SELECT GREATEST(COALESCE(MAX(id), 0) + 1, 900000) FROM ticket_item")
E2E_ITEM=$NEXT_ID; RACE_ITEM=$((NEXT_ID + 1)); JM_ITEM=$((NEXT_ID + 2))
RUN_TAG=$(basename "$OUT")
prepare_item $E2E_ITEM $E2E_STOCK "BENCH $RUN_TAG e2e"
prepare_item $RACE_ITEM $RACE_STOCK "BENCH $RUN_TAG race"
prepare_item $JM_ITEM $JM_STOCK "BENCH $RUN_TAG throughput"
echo "   items: e2e=$E2E_ITEM race=$RACE_ITEM throughput=$JM_ITEM"

JM_META=""
if [ "$SKIP_JMETER" = false ]; then
  echo "==> JMeter: $JM_THREADS threads x $JM_LOOPS loops against $JM_STOCK tickets"
  start_ts=$(date '+%Y-%m-%d %H:%M:%S')
  "$JAVA" -jar benchmark/apache-jmeter-5.6.3/bin/ApacheJMeter.jar -n \
    -t benchmark/booking/booking-throughput.jmx \
    -Jhost="$(echo "$BASE_URL" | sed -E 's#https?://([^:/]+).*#\1#')" \
    -Jport="$(echo "$BASE_URL" | sed -E 's#.*:([0-9]+).*#\1#')" \
    -Jthreads="$JM_THREADS" -Jloops="$JM_LOOPS" -Jitem="$JM_ITEM" -JuserBase="$(( (RANDOM * 32768 + RANDOM) * 1000 ))" \
    -l "$OUT/jmeter.jtl" -j "$OUT/jmeter.log" -e -o "$OUT/jmeter" | grep -E "summary =|Err:" | tail -3

  table="ticket_order_$(date +%Y%m)"
  accepted=$(mysql "SELECT COUNT(*) FROM $table WHERE ticket_item_id=$JM_ITEM AND order_date >= '$start_ts'")
  redis_after=$(redis GET "ticket:stock:item:{$JM_ITEM}")
  oversold=$([ "${accepted:-0}" -gt "$JM_STOCK" ] || [ "${redis_after:-0}" -lt 0 ] && echo true || echo false)
  JM_META="$OUT/jmeter-meta.json"
  printf '{"stock": %s, "threads": %s, "loops": %s, "accepted": %s, "redis_after": %s, "oversold": %s}\n' \
    "$JM_STOCK" "$JM_THREADS" "$JM_LOOPS" "${accepted:-0}" "${redis_after:-0}" "$oversold" > "$JM_META"
  echo "   accepted=$accepted redis_after=$redis_after oversold=$oversold"
fi

if [ "$SKIP_E2E" = true ]; then
  echo "==> Skipping the end-to-end test; JMeter dashboard: $OUT/jmeter/index.html"
  exit 0
fi

echo "==> End-to-end correctness test (waits for orders to expire - a few minutes with a 1-minute payment timeout)"
"$PYTHON" -u benchmark/booking/e2e_test.py --base-url "$BASE_URL" \
  --item $E2E_ITEM --stock $E2E_STOCK --race-item $RACE_ITEM --race-stock $RACE_STOCK \
  --flood-users $FLOOD_USERS --threads $THREADS \
  --mysql-container "$MYSQL_CONTAINER" --mysql-password "$MYSQL_PASSWORD" --redis-container "$REDIS_CONTAINER" \
  --out "$OUT/e2e.json" | tee "$OUT/e2e.log"
e2e_exit=${PIPESTATUS[0]}

"$PYTHON" benchmark/booking/report.py --e2e "$OUT/e2e.json" \
  ${JM_META:+--jmeter-dir "$OUT/jmeter" --jmeter-meta "$JM_META"} --out "$OUT" >/dev/null
echo "==> Report: $OUT/report.html  (Markdown: $OUT/report.md)"
exit $e2e_exit
