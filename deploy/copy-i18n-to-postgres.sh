#!/bin/bash
# One-time, on the EC2 box as root, after the deploy that split auth-service out of the BFF:
# copies the translations edited in /admin/i18n from MySQL (vetautet_auth.i18n_message) to the
# BFF's Postgres. Skipping it loses only edits; built-in texts are seeded anyway.
# Do not run it again later: it would overwrite newer edits.
set -euo pipefail
REGION=ap-south-1
get() { aws ssm get-parameter --region "$REGION" --name "/vetautet/prod/$1" --with-decryption --query Parameter.Value --output text; }

export MYSQL_PWD=$(get AUTH_DB_PASSWORD) PGPASSWORD=$(get NOTIFY_DB_PASSWORD) PGSSLMODE=require

rows=$(docker run --rm -e MYSQL_PWD mysql:8.4 mysql -h "$(get MYSQL_HOST)" -u vetautet --ssl-mode=REQUIRED \
  --default-character-set=utf8mb4 -N --raw vetautet_auth -e \
  "SELECT JSON_ARRAYAGG(JSON_OBJECT('msg_key', msg_key, 'locale', locale, 'value', value)) FROM i18n_message")

docker run --rm -i -e PGPASSWORD -e PGSSLMODE postgres:17-alpine \
  psql -h "$(get POSTGRES_HOST)" -U vetautet -d vetautet_notify -v ON_ERROR_STOP=1 <<SQL
INSERT INTO i18n_message (msg_key, locale, value)
SELECT msg_key, locale, value FROM json_to_recordset(\$rows\$${rows}\$rows\$::json) AS r(msg_key text, locale text, value text)
ON CONFLICT (msg_key, locale) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
SQL
