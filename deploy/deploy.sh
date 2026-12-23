#!/bin/bash
# Deploys on the EC2 box. CI runs it through SSM Run Command after pushing an image:
#   /opt/vetautet/deploy/deploy.sh java <sha>            one service to a new image
#   /opt/vetautet/deploy/deploy.sh java <sha> fe <sha>   several
#   /opt/vetautet/deploy/deploy.sh                       re-apply current tags (e.g. after a compose change)
set -euo pipefail

REPO_DIR=/opt/vetautet
REGION=ap-south-1
PARAM_PATH=/vetautet/prod

# The service workflows can finish at the same moment: one deploy at a time.
exec 9>/var/lock/vetautet-deploy.lock
flock 9

# Compose file, Caddyfile and seed SQL come from the (public) repo's main branch.
cd "$REPO_DIR"
git fetch --quiet --depth 1 origin main
git reset --quiet --hard origin/main
cd deploy

# Which image each service runs. Only the services named on the command line change.
touch .env.tags
grep -q '^REGISTRY=' .env.tags || echo "REGISTRY=$(aws sts get-caller-identity --query Account --output text).dkr.ecr.$REGION.amazonaws.com" >> .env.tags
while [ $# -ge 2 ]; do
  var="$(echo "$1" | tr '[:lower:]' '[:upper:]')_TAG"
  sed -i "/^$var=/d" .env.tags
  echo "$var=$2" >> .env.tags
  echo "deploy: $1 -> $2"
  shift 2
done

# A service never deployed on this box yet (fresh server, or a new service) starts on its newest
# image in ECR. A new service's first image may still be building in its own workflow: wait for it.
for svc in java auth nestjs fe; do
  var="$(echo "$svc" | tr '[:lower:]' '[:upper:]')_TAG"
  if ! grep -q "^$var=" .env.tags; then
    for _ in $(seq 1 40); do
      tag=$(aws ecr describe-images --region "$REGION" --repository-name "vetautet-$svc" \
        --query 'sort_by(imageDetails,&imagePushedAt)[-1].imageTags[0]' --output text 2>/dev/null) || tag=None
      [ "$tag" != None ] && [ -n "$tag" ] && break
      echo "deploy: no image for $svc in ECR yet, waiting"
      sleep 15
    done
    [ "$tag" != None ] && [ -n "$tag" ] || { echo "deploy: vetautet-$svc has no image in ECR" >&2; exit 1; }
    echo "deploy: $svc has no tag yet, using newest image $tag"
    echo "$var=$tag" >> .env.tags
  fi
done

# Secrets: SSM Parameter Store -> .env.secrets (root-only). /vetautet/prod/JWT_ACCESS_SECRET -> JWT_ACCESS_SECRET=...
umask 077
aws ssm get-parameters-by-path --region "$REGION" --path "$PARAM_PATH" --with-decryption \
  --query 'Parameters[].[Name,Value]' --output text \
  | awk -F'\t' '{ n = $1; sub(/.*\//, "", n); print n "=" $2 }' > .env.secrets.new
mv .env.secrets.new .env.secrets
for name in JWT_ACCESS_SECRET VETAUTET_ADMIN_TOKEN GEMINI_API_KEY MYSQL_ROOT_PASSWORD AUTH_DB_PASSWORD NOTIFY_DB_PASSWORD MYSQL_HOST POSTGRES_HOST; do
  grep -q "^$name=." .env.secrets || { echo "deploy: missing SSM parameter $PARAM_PATH/$name" >&2; exit 1; }
done

compose() { docker compose --env-file .env.tags --env-file .env.secrets "$@"; }
compose pull --quiet
compose up -d --remove-orphans          # recreates only containers whose image/config changed
docker image prune -af --filter until=168h >/dev/null   # keep a week of old images for rollback
compose ps --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}'
