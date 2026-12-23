#!/bin/bash
# One-time setup of a fresh RDS MySQL (run on the EC2 box as root, before the first deploy):
#   - database vetautet_auth + user vetautet for auth-service (TypeORM creates the tables itself)
#   - schema + seed data of the Java order service in database vetautet
# Not part of deploy.sh: the seed SQL inserts rows and must run exactly once.
set -euo pipefail
REGION=ap-south-1
get() { aws ssm get-parameter --region "$REGION" --name "/vetautet/prod/$1" --with-decryption --query Parameter.Value --output text; }

export MYSQL_HOST=$(get MYSQL_HOST) MYSQL_PWD=$(get MYSQL_ROOT_PASSWORD) AUTH_PW=$(get AUTH_DB_PASSWORD)
mysql() { docker run --rm -i -e MYSQL_PWD mysql:8.4 mysql -h "$MYSQL_HOST" -u admin --ssl-mode=REQUIRED --default-character-set=utf8mb4 "$@"; }

mysql <<SQL
CREATE DATABASE IF NOT EXISTS vetautet_auth CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'vetautet'@'%' IDENTIFIED BY '${AUTH_PW}';
ALTER USER 'vetautet'@'%' IDENTIFIED BY '${AUTH_PW}';
GRANT ALL PRIVILEGES ON vetautet_auth.* TO 'vetautet'@'%';
SQL
echo "init-rds: vetautet_auth + user vetautet ready"

if [ "$(mysql -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='vetautet'")" -gt 0 ]; then
  echo "init-rds: database vetautet already has tables, seed skipped"
else
  mysql < "$(dirname "$0")/../services/order-service/environment/mysql/init/ticket_init.sql"
  echo "init-rds: vetautet schema + seed loaded"
fi
mysql -e "SELECT table_schema, COUNT(*) tables FROM information_schema.tables WHERE table_schema IN ('vetautet','vetautet_auth') GROUP BY 1"
