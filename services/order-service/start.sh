#!/usr/bin/env bash
# One-shot dev runner: brings up MySQL/Redis/Kafka, builds, then starts the app.
#
# Usage:
#   ./start.sh                          # docker up + build + run (default port 1122)
#   ./start.sh --skip-docker            # infra already running, just build + run
#   ./start.sh --skip-build             # jar already built, just (docker +) run
#   ./start.sh --skip-docker --skip-build
#   ./start.sh -- --server.port=1123 --vetautet.kafka.group-prefix=dev-local
#                                        # anything after -- is passed to the jar

set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

SKIP_DOCKER=false
SKIP_BUILD=false
APP_ARGS=()

while [ $# -gt 0 ]; do
  case "$1" in
    --skip-docker) SKIP_DOCKER=true; shift ;;
    --skip-build)  SKIP_BUILD=true; shift ;;
    --)            shift; APP_ARGS+=("$@"); break ;;
    *)             APP_ARGS+=("$1"); shift ;;
  esac
done

wait_for_port() {
  local host=$1 port=$2 name=$3 timeout=${4:-90} waited=0
  echo "==> Waiting for $name ($host:$port)..."
  until (exec 3<>"/dev/tcp/$host/$port") 2>/dev/null; do
    exec 3>&- 2>/dev/null || true
    sleep 2
    waited=$((waited + 2))
    if [ "$waited" -ge "$timeout" ]; then
      echo "!! Timeout waiting for $name on $host:$port" >&2
      exit 1
    fi
  done
  exec 3>&- 2>/dev/null || true
  echo "==> $name is up."
}

if [ "$SKIP_DOCKER" = false ]; then
  echo "==> Starting MySQL / Redis / Kafka (docker compose)..."
  (cd environment && docker compose -f docker-compose-dev.yml up -d mysql redis kafka)
  wait_for_port localhost 3316 MySQL
  wait_for_port localhost 6319 Redis
  wait_for_port localhost 9092 Kafka
else
  echo "==> Skipping docker (--skip-docker)"
fi

if [ "$SKIP_BUILD" = false ]; then
  echo "==> Building project (mvn clean package -DskipTests)..."
  mvn -q clean package -DskipTests
else
  echo "==> Skipping build (--skip-build)"
fi

JAR=$(find vetautet-start/target -maxdepth 1 -name 'vetautet-start-*.jar' ! -name '*original*' | head -n1)
if [ -z "$JAR" ]; then
  echo "!! No jar found in vetautet-start/target. Run without --skip-build first." >&2
  exit 1
fi

echo "==> Starting application: $JAR"
# JAVA_HOME on this machine is pinned to a fixed JDK at the OS level and does not follow
# mise.toml, so it cannot be trusted here. Ask mise for the JDK this directory actually resolves
# to (17, per mise.toml) and fall back to plain `java` only if mise itself is unavailable.
if command -v mise >/dev/null 2>&1; then
  JAVA_BIN=$(mise which java)
else
  JAVA_BIN=java
fi
exec "$JAVA_BIN" -jar "$JAR" "${APP_ARGS[@]}"
