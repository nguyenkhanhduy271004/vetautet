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
- [Trợ lý chatbot](#trợ-lý-chatbot)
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
| 🤖 | **Trợ lý chatbot (Graph RAG)** | Trả lời về chính sách, tra chuyến và chỗ trống trực tiếp, xem đơn của chính khách. Truy hồi trên đồ thị tri thức trong Postgres với embedding chạy local |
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

## Trợ lý chatbot

Khách hỏi bằng tiếng Việt tự nhiên trong khung chat ở góc màn hình. Trợ lý dùng **Gemini** với
function calling và tự chọn nguồn để trả lời:

- **Chính sách** (trả vé, đổi vé, hành lý, ưu đãi, vé Tết…): tìm trên **đồ thị tri thức** (Graph RAG)
  dựng từ tài liệu chính sách, rồi chỉ trả lời theo những đoạn tìm được.
- **Chuyến, giá và chỗ trống**: tra trực tiếp hệ thống vé (Java, qua gRPC), nên số chỗ là số thật tại lúc hỏi.
- **Đơn hàng của khách**: chỉ đọc đơn của chính người đang đăng nhập (lấy từ JWT, không theo lời model).

Trợ lý không tự đặt, huỷ hay hoàn vé, và không bao giờ hỏi mật khẩu, OTP hay số thẻ.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/chatbot-policy.png"/><p align="center"><b>Hỏi chính sách:</b> trả lời từ đồ thị tri thức</p></td>
    <td width="50%"><img src="docs/screenshots/chatbot-trips.png"/><p align="center"><b>Hỏi chuyến:</b> giá và chỗ trống lấy trực tiếp</p></td>
  </tr>
</table>

### Quản trị kho tri thức

Admin quản lý dữ liệu của trợ lý ở `/admin/knowledge`:

- Thêm, sửa (hoặc tải file `.md`), nạp lại và xoá tài liệu chính sách.
- Mỗi tài liệu được chia đoạn, trích thực thể và quan hệ bằng Gemini, rồi tính embedding.
- Dữ liệu vé (ga, tuyến, tàu, giờ chạy, khoảng giá) tự đồng bộ từ Java **mỗi giờ**, hoặc bấm "Đồng bộ dữ liệu vé".
- Ô **Thử truy hồi** cho thấy trợ lý sẽ lấy những đoạn, thực thể và quan hệ nào cho một câu hỏi.

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/admin-knowledge.png"/><p align="center"><b>Danh sách tài liệu</b> và trạng thái nạp</p></td>
    <td width="50%"><img src="docs/screenshots/admin-knowledge-retrieval.png"/><p align="center"><b>Thử truy hồi:</b> đoạn, thực thể và quan hệ trong đồ thị</p></td>
  </tr>
</table>

Chi tiết kỹ thuật ở mục [Chi tiết kỹ thuật](#chi-tiết-kỹ-thuật) bên dưới.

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
  KAFKA -- vetautet.order.events --> GW
```

- **Web và mobile** chỉ nói chuyện với **NestJS** qua REST/JSON, xác thực bằng JWT access token và refresh token xoay vòng.
- **NestJS** là nơi duy nhất giữ thông tin đăng nhập và vai trò người dùng (DB `mysql-auth`). Nó xác thực JWT rồi chuyển `userId`/vai trò đã kiểm tra sang Java, nên Java không phải tin `userId` do client gửi lên.
- **NestJS → Java** qua **gRPC** (`proto/order.proto`) cho mọi thao tác vé và đơn hàng.
- **Java → NestJS** qua **gRPC** (`proto/auth.proto`): trước khi chốt giữ chỗ, Java hỏi lại xem người dùng còn tồn tại và còn hoạt động không. Đây là lớp bảo vệ bổ sung; nếu NestJS tạm thời không trả lời thì Java vẫn cho qua, vì yêu cầu đã được xác thực trước khi tới Java.
- **Java** xử lý đơn theo **Saga** qua Kafka (thanh toán → giữ chỗ → phát hành vé). Tồn kho và ghế nằm trong Redis để chịu tải Flash Sale. Đơn hàng được lưu vào bảng tách theo tháng.
- Log của NestJS và Java cùng đẩy về **ELK** (Logstash TCP 5044). Chỉ số đẩy về **Prometheus/Grafana**. **Dozzle** xem log container trực tiếp.

## Cấu trúc thư mục

Toàn bộ dự án nằm trong **một repo duy nhất** (monorepo):

```
vetautet/
  fe/       Web khách hàng + trang quản trị (Next.js)
  nestjs/   Auth + API gateway (NestJS)
  java/     Order service: DDD + Saga/Kafka/Redis (Spring Boot, Maven multi-module)
  mobile/   Ứng dụng khách hàng (React Native / Expo Router)
  proto/    File .proto gốc (được chép vào nestjs/ và java/ để mỗi bên build độc lập)
  docs/     Ảnh chụp giao diện cho README
  .github/workflows/   CI riêng cho từng phần, chỉ chạy khi thư mục tương ứng thay đổi
  docker-compose.yml (+ .dev/.test/.uat/.prod)   Dựng toàn bộ hệ thống ở máy local
```

Lịch sử commit của các repo cũ `vetautet-fe`, `vetautet-nestjs`, `vetautet-java` được giữ nguyên khi gộp, nên `git log -- fe/` vẫn xem được toàn bộ quá trình phát triển.

## Chạy dự án

### 1. Backend và web

Clone repo rồi chạy:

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

### 5. Thử chatbot

1. Lấy API key Gemini ở [Google AI Studio](https://aistudio.google.com/apikey) và thêm vào `.env` ở thư mục gốc
   (khi chạy NestJS ngoài Docker thì đặt trong `nestjs/.env.dev`). Không commit file này.
   ```bash
   GEMINI_API_KEY=<key>
   ```
2. Khởi động lại `nestjs`. Lần đầu NestJS tải model embedding (khoảng 120 MB) và tự nạp bộ chính sách mẫu.
3. Đăng nhập bằng tài khoản thường, bấm **"Hỏi trợ lý"** ở góc phải dưới, thử hỏi
   "Trả vé Tết mất phí bao nhiêu?" hoặc "Có chuyến Sài Gòn đi Hà Nội ngày 04/02/2027 không?".

## Chi tiết kỹ thuật

<details>
<summary><b>Trợ lý chatbot: Graph RAG + Gemini function calling</b></summary>

```
FE widget ──POST /chat/conversations/:id/messages (SSE)──► nestjs ChatService ◄──stream──► Gemini (function calling)
                                                              │  model gọi tool, nestjs chạy rồi gửi kết quả lại
             ┌────────────────────────┬──────────────────────┼───────────────────────┐
     search_knowledge          search_trips / price_calendar  my_orders / get_order   list_stations
   (đồ thị tri thức, RAM)        (gRPC Java, chỗ trống live)   (gRPC, chỉ đơn của user)

Kho tri thức (schema kg trong postgres-notify), quản lý ở /admin/knowledge:
  tài liệu chính sách (.md) ─chia đoạn─► Gemini trích thực thể/quan hệ (cache theo hash đoạn) ─┐
  dữ liệu vé từ Java (ga, tuyến, tàu, giờ, hạng ghế, khoảng giá; mỗi giờ) ─dựng đồ thị trực tiếp─┤
                                                     embedding multilingual-e5-small (local, ONNX)
                                                                                              ▼
                                         kg.chunk / kg.entity / kg.relation ──► GraphIndex trong RAM
  Truy hồi: thực thể gần câu hỏi → lan 1 bước theo quan hệ → xếp hạng đoạn (vector + đồ thị + từ khoá)
```

- NestJS tự chạy vòng lặp: gửi hội thoại cho Gemini, chạy tool model yêu cầu, gửi kết quả lại tới khi có
  câu trả lời. Lịch sử hội thoại lưu trong Postgres (`chat.message`).
- Cấu hình trong `nestjs/.env.dev`: `GEMINI_API_KEY`, `GEMINI_MODEL` (mặc định `gemini-3.5-flash-lite`),
  `GEMINI_FALLBACK_MODEL` (dùng khi model chính báo quá tải).
- Tool đơn hàng lấy user từ JWT, không từ câu chữ của model, nên không thể xem đơn người khác.
- `npm run kg:eval` đo truy hồi trên bộ câu hỏi mẫu (không cần DB hay API key). Hiện tại: Graph RAG
  đúng ở vị trí đầu 86%, top 4 là 100%; chỉ tìm theo vector là 74% và 91%.
- Chi tiết cách viết tài liệu: [nestjs/knowledge/README.md](nestjs/knowledge/README.md).

</details>

<details>
<summary><b>Thông báo realtime cho admin (Kafka + pg-boss + pg_notify + SSE)</b></summary>

```
java: đổi trạng thái đơn + INSERT outbox (cùng transaction) ──OutboxDispatcher──► Kafka vetautet.order.events
                                                          │ nestjs consumer group vetautet-admin-notifier
                                                          ▼ (commit offset sau khi pg-boss nhận job)
                                    pg-boss queue admin-notification.order-event   (postgres-notify)
                                                          │ worker: tra username, retry w/ backoff, DLQ
                                                          ▼
                        INSERT admin_notification ──AFTER INSERT trigger──► pg_notify('admin_notification')
                                                                              │ LISTEN (every nestjs replica)
FE /admin (bell, toast, /admin/notifications) ◄── SSE GET /admin/notifications/stream ◄── RxJS Subject
```

- Sự kiện: `ORDER_PLACED`, `ORDER_PAYMENT_SUBMITTED`, `ORDER_PAID`, `ORDER_CANCELLED` (kèm lý do, sau khi saga bồi hoàn), `ORDER_EXPIRED` (quá hạn thanh toán). Java phát chúng ở đúng nơi trạng thái thay đổi (`OrderTransactionalWriter`, `OrderSagaCoordinator`) qua outbox, nên không mất sự kiện khi một service chết giữa chừng.
- Kafka và outbox giao *ít nhất một lần*; trùng lặp bị chặn bởi `singletonKey` của pg-boss và `event_key = TYPE:orderNumber` của bảng `admin_notification`.
- Kafka dùng một consumer group cho mọi replica nestjs (mỗi sự kiện vào hàng đợi một lần); `pg_notify` mới là bước phát tới SSE của *mọi* replica.
- Java nén Kafka bằng LZ4; nestjs đăng ký codec LZ4 (`kafka-lz4.codec.ts`) vì kafkajs không tự đọc được. Địa chỉ broker: `KAFKA_BROKERS`.
- Code: `java/.../application/messaging/OrderEvent*.java`, `nestjs/src/notification/`, phía FE `fe/src/lib/sse-client.ts`, `fe/src/context/admin-notifications-context.tsx`, `fe/src/components/admin/`.
- Postgres chạy dưới tên `postgres-notify` (cổng host 5433); nestjs đọc `NOTIFY_DATABASE_URL`. Nếu Postgres hoặc Kafka tắt, gateway vẫn khởi động và thử lại pipeline ở nền.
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

Mỗi phần có workflow riêng trong `.github/workflows/` (`fe.yml`, `nestjs.yml`, `java.yml`, `mobile.yml`), build và test ở mọi push và PR có sửa thư mục của phần đó:
- Push lên `develop` deploy **dev + test**.
- `release/*` deploy **uat**.
- `main` hoặc tag `v*` deploy **prod**.

Riêng mobile chỉ chạy typecheck và lint. Deploy chạy bằng cách SSH vào một máy đã có sẵn repo này rồi chạy `docker compose pull/up` ở đó. Bước này tự bỏ qua cho đến khi bạn đặt các secret `DEPLOY_HOST`/`DEPLOY_USER`/`DEPLOY_SSH_KEY` trên GitHub Environment.
</details>

<details>
<summary><b>Những chỗ đơn giản hoá có chủ đích</b></summary>

- `proto/*.proto` được chép vào `nestjs/src/grpc/proto/` và `java/vetautet-controller/src/main/proto/` thay vì dùng chung qua registry. Khi đổi contract, phải tự cập nhật cả hai bản.
- Web lưu refresh token trong `localStorage`, không dùng httpOnly cookie. Đủ cho phạm vi dự án, chưa đạt chuẩn production. Mobile lưu token trong SecureStore.
- `uat`/`prod` đặt `DB_SYNCHRONIZE=false` cho nestjs nhưng dự án chưa có migration TypeORM. Cần thêm migration trước khi triển khai thật.
- Trang quản trị chỉ hiển thị những gì Java service đã có sẵn (Saga, tồn kho, bảo trì bảng theo tháng) cộng với quản lý người dùng bên nestjs. Không có truy vấn "liệt kê mọi đơn hàng" cho admin.
- `orderDate`/`paymentDeadline` được trả về dạng giờ không kèm múi giờ (theo múi giờ của JVM). Mobile tự suy ra độ lệch để hiển thị hạn giữ chỗ đúng giờ.
</details>
