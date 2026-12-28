# deploy/

Những gì chạy trên EC2 `vetautet-app` (tạo bằng `infra/terraform/app`).

| File | Vai trò |
|---|---|
| `docker-compose.yml` | Toàn bộ stack: Caddy, fe (web), nestjs (BFF), auth, java (order-service), Redis, Kafka. MySQL và Postgres nằm trên RDS. Không build gì, kéo image từ ECR theo commit SHA |
| `Caddyfile` | Cổng 80: `/api/*` vào NestJS, còn lại vào Next.js |
| `deploy.sh` | Cập nhật repo, đổi tag image, lấy secret từ SSM Parameter Store, `docker compose up -d` |

Trên server, repo được clone ở `/opt/vetautet`. Hai file sinh ra lúc deploy, không có trong git:
- `deploy/.env.tags`: `JAVA_TAG`, `AUTH_TAG`, `NESTJS_TAG`, `FE_TAG` (image đang chạy)
- `deploy/.env.secrets`: lấy từ `/vetautet/prod/*` trong SSM Parameter Store (quyền 600)

## Secret cần có trong SSM Parameter Store (SecureString)

`/vetautet/prod/` + `JWT_ACCESS_SECRET`, `VETAUTET_ADMIN_TOKEN`, `GEMINI_API_KEY`, `MYSQL_ROOT_PASSWORD`, `AUTH_DB_PASSWORD`, `NOTIFY_DB_PASSWORD`

Để gửi email cho khách: vé, huỷ và đổi vé, nhắc giờ tàu, báo có chỗ, mã đặt lại mật khẩu (thiếu thì hệ thống vẫn chạy, chỉ không gửi email, nên khách không tự đặt lại mật khẩu được):

- `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`: máy chủ gửi thư, ví dụ Amazon SES. `SMTP_PORT` mặc định 587; EC2 chặn cổng 25.
- `MAIL_FROM`: địa chỉ người gửi, thuộc tên miền đã xác minh với bên gửi thư.
- `TICKET_QR_SECRET`: chuỗi ngẫu nhiên (`openssl rand -hex 32`) để ký mã QR. Đừng đổi về sau: vé đã gửi sẽ không soát được nữa.

## Lần đầu deploy bản có auth-service

Làm theo thứ tự này trước khi merge vào `main`:

1. `terraform apply` trong `infra/terraform/ci` để có ECR repo `vetautet-auth`.
2. Chạy lần lượt `004_promotion.sql`, `005_payment_attempt.sql`, `006_release_seats.sql`, `008_seat_hold.sql`, `009_refund_amount.sql`, `010_promotion_limit.sql`, `011_ticket_changes_and_trips.sql` trong `services/order-service/environment/mysql/migrations` trên RDS, database `vetautet`. Chạy lại nhiều lần không sao.
3. Merge. Bốn workflow chạy song song; trong vài phút cho tới khi `auth` và `nestjs` cùng lên bản mới, đăng nhập có thể báo lỗi.
4. Nếu đã từng sửa bản dịch ở `/admin/i18n`: chạy `copy-i18n-to-postgres.sh` một lần. Bảng `i18n_message` trong MySQL sau đó không còn dùng.

## Lệnh hay dùng (trong Session Manager)

```bash
sudo -i
cd /opt/vetautet/deploy
cat .env.tags                                    # đang chạy image nào
docker compose --env-file .env.tags --env-file .env.secrets ps
docker compose --env-file .env.tags --env-file .env.secrets logs -f --tail 100 nestjs
/opt/vetautet/deploy/deploy.sh java <sha cũ>     # rollback một service
```
