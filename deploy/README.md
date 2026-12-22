# deploy/

Những gì chạy trên EC2 `vetautet-app` (tạo bằng `infra/terraform/app`).

| File | Vai trò |
|---|---|
| `docker-compose.yml` | Toàn bộ stack: Caddy, fe, nestjs, java, 2 MySQL, Postgres, Redis, Kafka. Không build gì, kéo image từ ECR theo commit SHA |
| `Caddyfile` | Cổng 80: `/api/*` vào NestJS, còn lại vào Next.js |
| `deploy.sh` | Cập nhật repo, đổi tag image, lấy secret từ SSM Parameter Store, `docker compose up -d` |

Trên server, repo được clone ở `/opt/vetautet`. Hai file sinh ra lúc deploy, không có trong git:
- `deploy/.env.tags`: `JAVA_TAG`, `NESTJS_TAG`, `FE_TAG` (image đang chạy)
- `deploy/.env.secrets`: lấy từ `/vetautet/prod/*` trong SSM Parameter Store (quyền 600)

## Secret cần có trong SSM Parameter Store (SecureString)

`/vetautet/prod/` + `JWT_ACCESS_SECRET`, `VETAUTET_ADMIN_TOKEN`, `GEMINI_API_KEY`, `MYSQL_ROOT_PASSWORD`, `AUTH_DB_PASSWORD`, `NOTIFY_DB_PASSWORD`

## Lệnh hay dùng (trong Session Manager)

```bash
sudo -i
cd /opt/vetautet/deploy
cat .env.tags                                    # đang chạy image nào
docker compose --env-file .env.tags --env-file .env.secrets ps
docker compose --env-file .env.tags --env-file .env.secrets logs -f --tail 100 nestjs
/opt/vetautet/deploy/deploy.sh java <sha cũ>     # rollback một service
```
