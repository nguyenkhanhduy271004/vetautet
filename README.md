<div align="center">

# 🚆 VéTàuTết

**Nền tảng đặt vé tàu Tết Bắc – Nam: web, mobile và backend microservices**

Tìm chuyến, chọn ghế, giữ chỗ và thanh toán trong vài bước. Vé điện tử có mã QR cho từng hành khách.
Hệ thống chịu được lượng truy cập lớn lúc mở bán vé Tết.

![Next.js](https://img.shields.io/badge/Web-Next.js-000000?logo=nextdotjs)
![React Native](https://img.shields.io/badge/Mobile-React%20Native%20%2F%20Expo-0B3D91?logo=expo)
![NestJS](https://img.shields.io/badge/Gateway-NestJS-E0234E?logo=nestjs)
![Spring Boot](https://img.shields.io/badge/Order-Spring%20Boot-6DB33F?logo=springboot)
![Kafka](https://img.shields.io/badge/Kafka-231F20?logo=apachekafka)
![Redis](https://img.shields.io/badge/Redis-DC382D?logo=redis&logoColor=white)
![MySQL](https://img.shields.io/badge/MySQL-4479A1?logo=mysql&logoColor=white)
![gRPC](https://img.shields.io/badge/gRPC-244c5a)

![VéTàuTết: web và mobile](docs/screenshots/showcase.png)

</div>

## Mục lục

- [Tính năng nổi bật](#tính-năng-nổi-bật)
- [Giao diện mobile](#giao-diện-mobile)
- [Giao diện web](#giao-diện-web)
- [Kiến trúc](#kiến-trúc)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Chạy dự án](#chạy-dự-án)
- [Chi tiết kỹ thuật](#chi-tiết-kỹ-thuật)

## Tính năng nổi bật

| | Tính năng | Mô tả |
|---|---|---|
| 🔎 | **Tìm chuyến thông minh** | Chọn ga có tìm kiếm không dấu, lịch giá thấp nhất theo ngày, dải giá ±3 ngày, lọc theo hạng ghế, giờ đi, khoảng giá và sắp xếp |
| 💺 | **Sơ đồ ghế realtime** | Ghế trống/đã đặt lấy trực tiếp từ Redis. Có thể để hệ thống tự xếp chỗ. Ghế vừa bị người khác đặt sẽ được báo ngay |
| ⏱️ | **Giữ chỗ khi đặt** | Đơn giữ chỗ 15 phút kèm đồng hồ đếm ngược. Hết hạn thì tự hủy và trả ghế. Có idempotency key để không bị trừ tiền 2 lần |
| ⚡ | **Flash Sale** | Giá vé Flash Sale theo khung giờ mở bán. Tồn kho được nạp sẵn (warm-up) vào Redis để chịu tải lúc cao điểm |
| 💳 | **Thanh toán đa kênh** | VNPAY/QR, MoMo, thẻ ATM/Visa/Master, tiền mặt. Tiến trình Saga hiển thị 5 bước: Tạo đơn → Thanh toán → Giữ chỗ → Phát hành → Hoàn tất |
| 🎫 | **Vé điện tử QR** | Mỗi hành khách một mã QR. Có thể chia sẻ vé và theo dõi mã vận đơn nếu nhận vé qua bưu điện |
| 📱 | **Ứng dụng mobile** | React Native (Expo) cho Android, iOS và web, giao diện thiết kế riêng cho mùa Tết |
| 🛠️ | **Trang quản trị** | Theo dõi Saga, tồn kho, quản lý người dùng, thông báo realtime (SSE) và chỉnh sửa bản dịch i18n |
| 🌐 | **Song ngữ** | Tiếng Việt / English trên web và trong thông báo lỗi của API |

## Giao diện mobile

![Luồng đặt vé trên mobile](docs/screenshots/mobile-flow.png)

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-login.png" width="200"/><br/><b>Đăng nhập</b></td>
    <td align="center"><img src="docs/screenshots/mobile-home.png" width="200"/><br/><b>Trang chủ</b></td>
    <td align="center"><img src="docs/screenshots/mobile-calendar.png" width="200"/><br/><b>Lịch giá vé</b></td>
    <td align="center"><img src="docs/screenshots/mobile-results.png" width="200"/><br/><b>Kết quả tìm kiếm</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-seat.png" width="200"/><br/><b>Chọn ghế</b></td>
    <td align="center"><img src="docs/screenshots/mobile-passengers.png" width="200"/><br/><b>Thông tin hành khách</b></td>
    <td align="center"><img src="docs/screenshots/mobile-payment.png" width="200"/><br/><b>Thanh toán, giữ chỗ</b></td>
    <td align="center"><img src="docs/screenshots/mobile-ticket.png" width="200"/><br/><b>Vé điện tử QR</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/mobile-orders.png" width="200"/><br/><b>Vé của tôi</b></td>
    <td align="center"><img src="docs/screenshots/mobile-account.png" width="200"/><br/><b>Tài khoản</b></td>
    <td></td><td></td>
  </tr>
</table>

## Giao diện web

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/web-home.png"/><p align="center"><b>Trang chủ:</b> tìm chuyến và gợi ý tuyến</p></td>
    <td width="50%"><img src="docs/screenshots/web-results.png"/><p align="center"><b>Kết quả:</b> lịch giá theo ngày, bộ lọc, sắp xếp</p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/web-seat.png"/><p align="center"><b>Chọn ghế:</b> sơ đồ toa và tóm tắt đặt vé</p></td>
    <td width="50%"><img src="docs/screenshots/web-checkout.png"/><p align="center"><b>Thanh toán:</b> tiến trình Saga và chi tiết vé</p></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/screenshots/web-orders.png"/><p align="center"><b>Đơn hàng của tôi</b></p></td>
    <td></td>
  </tr>
</table>

## Kiến trúc

```mermaid
flowchart LR
  subgraph Clients
    WEB["Web<br/>Next.js"]
    MOB["Mobile<br/>React Native / Expo"]
  end
  WEB -- REST + JWT --> GW
  MOB -- REST + JWT --> GW
  subgraph Gateway
    GW["NestJS API gateway<br/>Auth · JWT · i18n · SSE"]
    AUTHDB[(mysql-auth)]
    PG[(postgres-notify<br/>pg-boss)]
  end
  GW --- AUTHDB
  GW --- PG
  GW -- gRPC order.proto --> JAVA
  JAVA -- gRPC auth.proto --> GW
  subgraph "Order service"
    JAVA["Spring Boot<br/>DDD · Saga"]
    MYSQL[(MySQL<br/>bảng đơn theo tháng)]
    REDIS[(Redis<br/>tồn kho · ghế)]
    KAFKA{{Kafka}}
  end
  JAVA --- MYSQL
  JAVA --- REDIS
  JAVA <--> KAFKA
```

- **Web và mobile** chỉ nói chuyện với **NestJS** qua REST/JSON, xác thực bằng JWT access token và refresh token xoay vòng.
- **NestJS** là nơi duy nhất giữ thông tin đăng nhập và vai trò người dùng (DB `mysql-auth`). Nó xác thực JWT rồi chuyển `userId`/vai trò đã kiểm tra sang Java, nên Java không phải tin `userId` do client gửi lên.
- **NestJS → Java** qua **gRPC** (`proto/order.proto`) cho mọi thao tác vé và đơn hàng.
- **Java → NestJS** qua **gRPC** (`proto/auth.proto`): trước khi chốt giữ chỗ, Java hỏi lại xem người dùng còn tồn tại và còn hoạt động không. Đây là lớp bảo vệ bổ sung; nếu NestJS tạm thời không trả lời thì Java vẫn cho qua, vì yêu cầu đã được xác thực trước khi tới Java.
- **Java** xử lý đơn theo **Saga** qua Kafka (thanh toán → giữ chỗ → phát hành vé). Tồn kho và ghế nằm trong Redis để chịu tải Flash Sale. Đơn hàng được lưu vào bảng tách theo tháng.
- Log của NestJS và Java cùng đẩy về **ELK** (Logstash TCP 5044). Chỉ số đẩy về **Prometheus/Grafana**. **Dozzle** xem log container trực tiếp.

## Cấu trúc thư mục

```
vetautet/
  mobile/   Ứng dụng React Native (Expo Router, TypeScript): app khách hàng      ← nằm trong repo này
  proto/    File .proto gốc (được chép vào nestjs/ và java/ để mỗi bên build độc lập)
  docs/     Ảnh chụp giao diện cho README
  docker-compose.yml (+ .dev/.test/.uat/.prod)   Dựng toàn bộ hệ thống ở máy local
  nestjs/   Auth + API gateway (NestJS)           → repo riêng: vetautet-nestjs
  java/     Order service: DDD + Saga/Kafka/Redis  → repo riêng: vetautet-java
  fe/       Web khách hàng + admin (Next.js)       → repo riêng: vetautet-fe
```

| Repo | Vai trò |
|---|---|
| [vetautet-fe](https://github.com/nguyenkhanhduy271004/vetautet-fe) | Web khách hàng và trang quản trị |
| [vetautet-nestjs](https://github.com/nguyenkhanhduy271004/vetautet-nestjs) | API gateway, xác thực, thông báo, i18n |
| [vetautet-java](https://github.com/nguyenkhanhduy271004/vetautet-java) | Dịch vụ vé/đơn hàng, Saga, tồn kho |

## Chạy dự án

### 1. Backend và web

Clone thêm 3 repo `fe`, `nestjs`, `java` vào cùng thư mục rồi chạy:

```bash
cp .env.example .env            # JWT secret + admin token: đổi giá trị mặc định nếu dùng ngoài máy local
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d --build
```

Lần đầu build khá lâu (Maven + npm). Sau đó:

| Dịch vụ | URL |
|---|---|
| Web | http://localhost:3001 |
| NestJS API (gateway) | http://localhost:3002 |
| Java API (gọi thẳng, bỏ qua xác thực, chỉ để debug) | http://localhost:1122 |
| Kibana | http://localhost:5601 |
| Dozzle (log container) | http://localhost:9999 |
| Grafana | http://localhost:3030 (admin/admin) |
| Prometheus | http://localhost:9090 |

### 2. Mobile

```bash
cd mobile
npm install
npx expo start          # bấm a (Android), i (iOS), w (web) hoặc quét QR bằng Expo Go
```

App tự gọi API ở cổng 3002 trên máy đang chạy Metro. Muốn chỉ định địa chỉ khác thì đặt `EXPO_PUBLIC_API_URL`.
Chi tiết xem [mobile/README.md](mobile/README.md).

### 3. Dữ liệu mẫu dịp Tết

DB dev chỉ có vài chuyến cuối tháng 11/2026. Chạy script sau để thêm chuyến 03–06/02/2027:

```bash
docker exec -i vetautet-java-mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" vetautet' < mobile/scripts/seed-tet-trips.sql
```

Mã ga có trong dữ liệu: `SGN`, `HAN`, `DAD`, `HUE`, `NTR`.

### 4. Thử luồng đặt vé

1. Đăng ký tài khoản (web `/register` hoặc trên app).
2. Tìm chuyến SGN → HAN ngày 04/02/2027, chọn ghế, nhập hành khách, giữ chỗ, rồi thanh toán.
3. Xem đơn chuyển `CREATED` → `PAYMENT_PROCESSING` → `COMPLETED`. Màn hình tự cập nhật; xong sẽ hiện vé QR.
4. Thử trang quản trị: nâng tài khoản lên ADMIN,
   ```bash
   docker compose exec mysql-auth mysql -uroot -proot1234 vetautet_auth \
     -e "UPDATE jwt_user SET role='ADMIN' WHERE username='<your-username>';"
   ```
   rồi đăng xuất và đăng nhập lại (vai trò nằm trong JWT), sau đó vào `/admin`.

## Chi tiết kỹ thuật

<details>
<summary><b>Thông báo realtime cho admin (pg-boss + pg_notify + SSE)</b></summary>

```
POST /orders, /orders/:n/pay (nestjs) ──pg-boss send──► queue admin-notification.order-event   (postgres-notify)
                                                          │ worker: enrich via gRPC getOrder, retry w/ backoff, DLQ
                                                          ▼
                        INSERT admin_notification ──AFTER INSERT trigger──► pg_notify('admin_notification')
                                                                              │ LISTEN (every nestjs replica)
FE /admin (bell, toast, /admin/notifications) ◄── SSE GET /admin/notifications/stream ◄── RxJS Subject
```

- Code: `nestjs/src/notification/`, phía FE `fe/src/lib/sse-client.ts`, `fe/src/context/admin-notifications-context.tsx`, `fe/src/components/admin/`.
- Postgres chạy dưới tên `postgres-notify` (cổng host 5433); nestjs đọc `NOTIFY_DATABASE_URL`. Nếu Postgres tắt, gateway vẫn khởi động và thử lại pipeline ở nền.
- Luồng SSE được đọc bằng `fetch` (không dùng `EventSource`) để gửi JWT trong header `Authorization`. Khi kết nối lại, client gửi `Last-Event-ID` và server phát lại các thông báo bị lỡ.
- Trạng thái đã đọc dùng chung cho mọi admin (một hộp thư) và đồng bộ trực tiếp giữa các tab.
- REST: `GET /admin/notifications?limit&beforeId&unreadOnly`, `GET /admin/notifications/unread-count`, `PATCH /admin/notifications/:id/read`, `POST /admin/notifications/read-all` (chỉ ADMIN).
- Test nhanh mà không cần đặt đơn:
  ```bash
  docker compose exec postgres-notify psql -U vetautet -d vetautet_notify -c \
    "INSERT INTO admin_notification (event_key,type,title,message) VALUES ('manual:'||now(),'ORDER_PLACED','Đơn hàng thử','Chỉ để test SSE');"
  ```
</details>

<details>
<summary><b>i18n (Tiếng Việt / English)</b></summary>

- **Backend (nestjs)**: chuỗi dịch nằm trong bảng `i18n_message` (`msg_key`, `locale`, `value`) của `mysql-auth`. Giá trị mặc định trong `nestjs/src/i18n/i18n.seed.ts` chỉ được thêm khi còn thiếu, nên bản đã sửa không bị ghi đè khi khởi động lại. Chuỗi được đọc từ cache trong bộ nhớ (nạp lại mỗi 60 giây và sau mỗi lần sửa).
  - Ngôn ngữ của mỗi request: `?lang=en` > `X-Lang` > `Accept-Language` > `vi`.
  - Ném key thay vì câu chữ: `throw new NotFoundException('user.not_found')`, hoặc `new AppException(HttpStatus.BAD_REQUEST, 'user.username_taken', { username })` khi cần tham số. `I18nExceptionFilter` trả về `{ statusCode, error, code, message, errors? }`, trong đó `message` đã dịch và `code` là key cố định.
  - Validation: thêm `V` vào decorator của class-validator (`@MinLength(8, V)`) để có thông báo như "Mật khẩu phải có ít nhất 8 ký tự".
  - Lỗi nghiệp vụ của Java (`failureCode`) map sang `order.failure.<CODE>`; mã trạng thái gRPC map sang `grpc.*`.
  - API/UI quản trị: `GET /admin/i18n/messages?q=`, `PUT /admin/i18n/messages/:key`, `POST /admin/i18n/reload`, trang `/admin/i18n`.
- **Web**: từ điển có kiểu ở `fe/src/i18n/messages/{vi,en}/<namespace>.ts` (vi là bản gốc; en được kiểm tra kiểu theo vi nên thiếu key sẽ lỗi build). Nút chuyển VI/EN lưu cookie, và mọi API call đều gửi `Accept-Language`.
- **Mobile**: hiện chỉ có tiếng Việt.
</details>

<details>
<summary><b>Môi trường và CI/CD</b></summary>

`docker compose -f docker-compose.yml -f docker-compose.<env>.yml up -d` với `dev` / `test` / `uat` / `prod`.

Mỗi repo ứng dụng có `.github/workflows/ci-cd.yml` để build và test ở mọi push và PR:
- Push lên `develop` deploy **dev + test**.
- `release/*` deploy **uat**.
- `main` hoặc tag `v*` deploy **prod**.

Deploy chạy bằng cách SSH vào một máy đã có sẵn repo này rồi chạy `docker compose pull/up` ở đó. Bước này tự bỏ qua cho đến khi bạn đặt các secret `DEPLOY_HOST`/`DEPLOY_USER`/`DEPLOY_SSH_KEY` trên GitHub Environment.
</details>

<details>
<summary><b>Những chỗ đơn giản hoá có chủ đích</b></summary>

- `proto/*.proto` được chép vào `nestjs/src/grpc/proto/` và `java/vetautet-controller/src/main/proto/` thay vì dùng chung qua registry. Khi đổi contract, phải tự cập nhật cả hai bản.
- Web lưu refresh token trong `localStorage`, không dùng httpOnly cookie. Đủ cho phạm vi dự án, chưa đạt chuẩn production. Mobile lưu token trong SecureStore.
- `uat`/`prod` đặt `DB_SYNCHRONIZE=false` cho nestjs nhưng dự án chưa có migration TypeORM. Cần thêm migration trước khi triển khai thật.
- Trang quản trị chỉ hiển thị những gì Java service đã có sẵn (Saga, tồn kho, bảo trì bảng theo tháng) cộng với quản lý người dùng bên nestjs. Không có truy vấn "liệt kê mọi đơn hàng" cho admin.
- `orderDate`/`paymentDeadline` được trả về dạng giờ không kèm múi giờ (theo múi giờ của JVM). Mobile tự suy ra độ lệch để hiển thị hạn giữ chỗ đúng giờ.
</details>
