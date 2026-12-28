<div align="center">

# 🚆 VéTàuTết

**Nền tảng đặt vé tàu Tết Bắc – Nam: web, mobile và backend microservices**

Tìm chuyến, chọn ghế, giữ chỗ và thanh toán trong vài bước. Vé điện tử có mã QR cho từng hành khách.
Hệ thống chịu được lượng truy cập lớn lúc mở bán vé Tết.

<picture><img src="https://img.shields.io/badge/Web-Next.js-000000?logo=nextdotjs" alt="Next.js"/></picture>
<picture><img src="https://img.shields.io/badge/Mobile-React%20Native%20%2F%20Expo-0B3D91?logo=expo" alt="React Native"/></picture>
<picture><img src="https://img.shields.io/badge/BFF%20%2B%20Auth-NestJS-E0234E?logo=nestjs" alt="NestJS"/></picture>
<picture><img src="https://img.shields.io/badge/Order-Spring%20Boot-6DB33F?logo=springboot" alt="Spring Boot"/></picture>
<picture><img src="https://img.shields.io/badge/Kafka-231F20?logo=apachekafka" alt="Kafka"/></picture>
<picture><img src="https://img.shields.io/badge/Redis-DC382D?logo=redis&amp;logoColor=white" alt="Redis"/></picture>
<picture><img src="https://img.shields.io/badge/MySQL-4479A1?logo=mysql&amp;logoColor=white" alt="MySQL"/></picture>
<picture><img src="https://img.shields.io/badge/gRPC-244c5a" alt="gRPC"/></picture>

<picture><img src="docs/screenshots/showcase.png" alt="VéTàuTết: web và mobile"/></picture>

</div>

## Mục lục

- [Tính năng nổi bật](#tính-năng-nổi-bật)
- [Giao diện mobile](#giao-diện-mobile)
- [Giao diện web](#giao-diện-web)
- [Trang quản trị](#trang-quản-trị)
- [Trợ lý chatbot](#trợ-lý-chatbot)
- [Kiến trúc](#kiến-trúc)
- [Cấu trúc thư mục](#cấu-trúc-thư-mục)
- [Chạy dự án](#chạy-dự-án)
- [Chi tiết kỹ thuật](#chi-tiết-kỹ-thuật)

## Tính năng nổi bật

| | Tính năng | Mô tả |
|---|---|---|
| 🔎 | **Tìm chuyến thông minh** | Chọn ga bằng tìm kiếm không dấu hoặc bản đồ 63 tỉnh thành (chọn tỉnh quê là ra ga gần nhất), lịch giá thấp nhất theo ngày, dải giá ±3 ngày, lọc theo hạng ghế, giờ đi, khoảng giá và sắp xếp |
| 💺 | **Sơ đồ ghế realtime** | Vẽ theo toa như sơ đồ của đường sắt: ghế đánh số zíc zắc, giường nằm chia khoang và tầng. Ghế trống/đã đặt lấy trực tiếp từ Redis. Có thể để hệ thống tự xếp chỗ. Ghế vừa bị người khác đặt sẽ được báo ngay |
| ⏱️ | **Giữ chỗ khi đặt** | Đơn giữ chỗ 15 phút kèm đồng hồ đếm ngược. Hết hạn thì tự hủy và trả ghế. Có idempotency key để bấm hai lần vẫn chỉ ra một đơn |
| ⚡ | **Flash sale và sự kiện** | Admin tạo chương trình, chọn hạng ghế, hẹn giờ. Trang chủ hiện đồng hồ đếm ngược, giá giảm tính ở máy chủ |
| 💳 | **Thanh toán (sandbox)** | Chuyển sang trang thanh toán **MoMo** và **VNPAY** môi trường test, không trừ tiền thật. Đơn chỉ được xử lý sau khi cổng thanh toán xác nhận bằng chữ ký. Tiến trình Saga hiển thị 5 bước: Tạo đơn → Thanh toán → Giữ chỗ → Phát hành → Hoàn tất |
| 🎫 | **Vé điện tử QR** | Mỗi hành khách một mã QR. Có thể chia sẻ vé và theo dõi mã vận đơn nếu nhận vé qua bưu điện |
| 🔁 | **Vé khứ hồi** | Đặt chuyến đi rồi thêm chuyến về, thanh toán một lần cho cả hai chiều. Sau đó đổi hoặc trả riêng từng chiều |
| 👪 | **Vé ưu đãi** | Trẻ em giảm 25%, người từ 60 tuổi 15%, sinh viên 10%, khuyết tật nặng 30%. Đang có khuyến mãi thì lấy giá thấp hơn, không cộng dồn |
| ♻️ | **Đổi và trả vé** | Đổi sang chuyến khác cùng tuyến (phí 20.000đ mỗi vé cộng chênh lệch), trả cả đơn hoặc chỉ vài vé. Khách xem phí trước khi xác nhận |
| 🔔 | **Báo có chỗ, nhắc giờ đi** | Hạng ghế đã hết thì đăng ký nhận email khi có chỗ lại. Trước giờ tàu chạy 24 giờ hệ thống gửi email nhắc |
| 📷 | **Soát vé bằng điện thoại** | Nhân viên quét QR trong ứng dụng mobile, đối chiếu giấy tờ rồi xác nhận lên tàu. Vé đã dùng, đã trả hoặc chưa tới giờ đều bị từ chối kèm lý do |
| 🔐 | **Tài khoản an toàn** | Quên mật khẩu qua email, đổi mật khẩu, giới hạn số lần gọi API đăng nhập, đăng ký, đặt vé |
| 📱 | **Ứng dụng mobile** | React Native (Expo) cho Android, iOS và web, giao diện thiết kế riêng cho mùa Tết |
| 🤖 | **Trợ lý chatbot (Graph RAG)** | Trả lời về chính sách, tra chuyến và chỗ trống trực tiếp, xem đơn của chính khách. Truy hồi trên đồ thị tri thức trong Postgres với embedding chạy local |
| 🛠️ | **Trang quản trị** | Thống kê doanh thu, tra cứu đơn, quản lý chuyến tàu, khuyến mãi, người dùng, thông báo realtime (SSE), kho tri thức chatbot và bản dịch |
| 🌐 | **Song ngữ** | Tiếng Việt / English trên web, mobile và trong thông báo lỗi của API |

## Giao diện mobile

Bấm vào ảnh để phóng to ngay tại chỗ.

<table>
  <tr>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-login.png" width="190" alt=""/></picture><br/><b>Đăng nhập</b></summary><picture><img src="docs/screenshots/mobile-login.png" width="390" alt=""/></picture></details></td>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-home.png" width="190" alt=""/></picture><br/><b>Trang chủ</b></summary><picture><img src="docs/screenshots/mobile-home.png" width="390" alt=""/></picture></details></td>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-calendar.png" width="190" alt=""/></picture><br/><b>Lịch giá vé</b></summary><picture><img src="docs/screenshots/mobile-calendar.png" width="390" alt=""/></picture></details></td>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-results.png" width="190" alt=""/></picture><br/><b>Kết quả tìm kiếm</b></summary><picture><img src="docs/screenshots/mobile-results.png" width="390" alt=""/></picture></details></td>
  </tr>
  <tr>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-seat.png" width="190" alt=""/></picture><br/><b>Chọn ghế</b></summary><picture><img src="docs/screenshots/mobile-seat.png" width="390" alt=""/></picture></details></td>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-passengers.png" width="190" alt=""/></picture><br/><b>Hành khách</b></summary><picture><img src="docs/screenshots/mobile-passengers.png" width="390" alt=""/></picture></details></td>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-payment.png" width="190" alt=""/></picture><br/><b>Thanh toán, giữ chỗ</b></summary><picture><img src="docs/screenshots/mobile-payment.png" width="390" alt=""/></picture></details></td>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-ticket.png" width="190" alt=""/></picture><br/><b>Vé điện tử QR</b></summary><picture><img src="docs/screenshots/mobile-ticket.png" width="390" alt=""/></picture></details></td>
  </tr>
  <tr>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-orders.png" width="190" alt=""/></picture><br/><b>Vé của tôi</b></summary><picture><img src="docs/screenshots/mobile-orders.png" width="390" alt=""/></picture></details></td>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-account.png" width="190" alt=""/></picture><br/><b>Tài khoản</b></summary><picture><img src="docs/screenshots/mobile-account.png" width="390" alt=""/></picture></details></td>
    <td align="center" valign="top"><details><summary><picture><img src="docs/screenshots/mobile-scan.png" width="190" alt=""/></picture><br/><b>Soát vé (nhân viên)</b></summary><picture><img src="docs/screenshots/mobile-scan.png" width="390" alt=""/></picture></details></td>
  </tr>
</table>

## Giao diện web

Bấm vào từng dòng để mở ảnh.

<details open>
<summary><b>Trang chủ</b>: tìm chuyến và khuyến mãi đang chạy</summary>
<br/>

<picture><img src="docs/screenshots/web-home.png" alt=""/></picture>

</details>

<details>
<summary><b>Bản đồ 63 tỉnh thành</b>: chọn tỉnh quê để ra ga gần nhất</summary>
<br/>

<picture><img src="docs/screenshots/web-map.png" alt=""/></picture>

</details>

<details>
<summary><b>Kết quả</b>: lịch giá theo ngày, bộ lọc, sắp xếp</summary>
<br/>

<picture><img src="docs/screenshots/web-results.png" alt=""/></picture>

</details>

<details>
<summary><b>Chọn ghế</b>: sơ đồ toa và tóm tắt đặt vé</summary>
<br/>

<picture><img src="docs/screenshots/web-seat.png" alt=""/></picture>

</details>

<details>
<summary><b>Đơn hàng</b>: tiến trình Saga và chi tiết vé</summary>
<br/>

<picture><img src="docs/screenshots/web-checkout.png" alt=""/></picture>

</details>

<details>
<summary><b>Đơn hàng của tôi</b>: trạng thái và lịch sử đặt vé</summary>
<br/>

<picture><img src="docs/screenshots/web-orders.png" alt=""/></picture>

</details>

## Trang quản trị

Vào `/admin` bằng tài khoản có vai trò ADMIN. Bấm vào từng dòng để mở ảnh.

<details open>
<summary><b>Tổng quan</b>: doanh thu, vé bán, tỷ lệ thanh toán so với kỳ trước, biểu đồ theo ngày và theo tuyến, cảnh báo đơn đã thu tiền nhưng chưa có vé</summary>
<br/>

<picture><img src="docs/screenshots/admin-dashboard.png" alt=""/></picture>

</details>

<details>
<summary><b>Đơn hàng</b>: tìm theo mã đơn, tên khách, số giấy tờ, tên đăng nhập; lọc theo ngày và trạng thái</summary>
<br/>

<picture><img src="docs/screenshots/admin-orders.png" alt=""/></picture>

</details>

<details>
<summary><b>Chuyến tàu</b>: lịch chạy, số chỗ đã giữ, giá và trạng thái</summary>
<br/>

<picture><img src="docs/screenshots/admin-trips.png" alt=""/></picture>

</details>

<details>
<summary><b>Thêm, sửa, huỷ chuyến</b>: huỷ chuyến thì hoàn 100% và gửi email cho mọi khách</summary>
<br/>

<picture><img src="docs/screenshots/admin-trip-edit.png" alt=""/></picture>

</details>

<details>
<summary><b>Khuyến mãi</b>: flash sale và sự kiện đặc biệt</summary>
<br/>

<picture><img src="docs/screenshots/admin-promotions.png" alt=""/></picture>

</details>

<details>
<summary><b>Tạo, sửa khuyến mãi</b>: chọn hạng ghế, hẹn giờ, xem trước giá sau giảm, công bố hoặc gỡ xuống</summary>
<br/>

<picture><img src="docs/screenshots/admin-promotion-edit.png" alt=""/></picture>

</details>

<details>
<summary><b>Người dùng</b>: đổi vai trò (khách, nhân viên soát vé, quản trị), khoá hoặc mở tài khoản</summary>
<br/>

<picture><img src="docs/screenshots/admin-users.png" alt=""/></picture>

</details>

<details>
<summary><b>Thông báo</b>: đơn mới và thanh toán hiện ngay khi phát sinh</summary>
<br/>

<picture><img src="docs/screenshots/admin-notifications.png" alt=""/></picture>

</details>

<details>
<summary><b>Ngôn ngữ</b>: sửa thông báo của máy chủ, tiếng Việt và tiếng Anh</summary>
<br/>

<picture><img src="docs/screenshots/admin-i18n.png" alt=""/></picture>

</details>

Giá giảm được tính ở Order service lúc tìm chuyến và lúc đặt vé, giá gốc trong DB không đổi.

Các trang này cần `VETAUTET_ADMIN_TOKEN` giống nhau ở BFF, auth-service và order-service, nếu không sẽ báo 403.
DB đã có từ trước cần chạy các file còn thiếu trong `services/order-service/environment/mysql/migrations/` (tới `011_ticket_changes_and_trips.sql`), theo thứ tự số, **trước** khi chạy order-service bản mới. Chạy lại nhiều lần không sao.

## Trợ lý chatbot

Khách hỏi bằng tiếng Việt tự nhiên trong khung chat ở góc màn hình (web) hoặc tab **Trợ lý** (mobile),
không cần đăng nhập. Trợ lý dùng **Gemini** với
function calling và tự chọn nguồn để trả lời:

- **Chính sách** (trả vé, đổi vé, hành lý, ưu đãi, vé Tết…): tìm trên **đồ thị tri thức** (Graph RAG)
  dựng từ tài liệu chính sách, rồi chỉ trả lời theo những đoạn tìm được.
- **Chuyến, giá và chỗ trống**: tra trực tiếp hệ thống vé (Java, qua gRPC), nên số chỗ là số thật tại lúc hỏi.
- **Đơn hàng của khách**: chỉ đọc đơn của chính người đang đăng nhập (lấy từ JWT, không theo lời model).

Trợ lý không tự đặt, huỷ hay hoàn vé, và không bao giờ hỏi mật khẩu, OTP hay số thẻ.

<details>
<summary><b>Hỏi chính sách</b>: trả lời từ đồ thị tri thức</summary>
<br/>

<picture><img src="docs/screenshots/chatbot-policy.png" alt=""/></picture>

</details>

<details>
<summary><b>Hỏi chuyến</b>: giá và chỗ trống lấy trực tiếp</summary>
<br/>

<picture><img src="docs/screenshots/chatbot-trips.png" alt=""/></picture>

</details>

### Quản trị kho tri thức

Admin quản lý dữ liệu của trợ lý ở `/admin/knowledge`:

- Thêm, sửa (hoặc tải file `.md`), nạp lại và xoá tài liệu chính sách.
- Mỗi tài liệu được chia đoạn, trích thực thể và quan hệ bằng Gemini, rồi tính embedding.
- Dữ liệu vé (ga, tuyến, tàu, giờ chạy, khoảng giá) tự đồng bộ từ Java **mỗi giờ**, hoặc bấm "Đồng bộ dữ liệu vé".
- Ô **Thử truy hồi** cho thấy trợ lý sẽ lấy những đoạn, thực thể và quan hệ nào cho một câu hỏi.

<details>
<summary><b>Danh sách tài liệu</b>: trạng thái nạp của từng tài liệu</summary>
<br/>

<picture><img src="docs/screenshots/admin-knowledge.png" alt=""/></picture>

</details>

<details>
<summary><b>Thử truy hồi</b>: đoạn, thực thể và quan hệ trong đồ thị</summary>
<br/>

<picture><img src="docs/screenshots/admin-knowledge-retrieval.png" alt=""/></picture>

</details>

Chi tiết kỹ thuật ở mục [Chi tiết kỹ thuật](#chi-tiết-kỹ-thuật) bên dưới.

## Kiến trúc

```mermaid
flowchart LR
  subgraph Clients
    WEB["Web<br/>Next.js"]
    MOB["Mobile<br/>React Native / Expo"]
  end
  WEB -- REST + JWT --> BFF
  MOB -- REST + JWT --> BFF
  subgraph "BFF"
    BFF["NestJS<br/>REST · kiểm tra JWT · i18n · chatbot · SSE"]
    PG[(Postgres<br/>thông báo · chatbot · bản dịch)]
  end
  subgraph "Auth service"
    AUTH["NestJS<br/>tài khoản · mật khẩu · cấp token"]
    AUTHDB[(MySQL<br/>vetautet_auth)]
  end
  BFF --- PG
  AUTH --- AUTHDB
  BFF -- gRPC auth.proto --> AUTH
  BFF -- gRPC order.proto --> JAVA
  JAVA -- gRPC auth.proto --> AUTH
  subgraph "Order service"
    JAVA["Spring Boot<br/>DDD · Saga"]
    MYSQL[(MySQL<br/>bảng đơn theo tháng)]
    REDIS[(Redis<br/>tồn kho · ghế)]
    KAFKA{{Kafka}}
  end
  JAVA --- MYSQL
  JAVA --- REDIS
  JAVA <--> KAFKA
  KAFKA -- vetautet.order.events --> BFF
```

- **Web và mobile** chỉ gọi **BFF** (backend for frontend) qua REST/JSON. BFF không giữ tài khoản hay đơn hàng: nó kiểm tra JWT, gọi các service bên trong qua gRPC và gộp dữ liệu theo màn hình, ví dụ `GET /home` trả cả ga và khuyến mãi trong một lần gọi.
- **Auth service** là nơi duy nhất giữ tài khoản, mật khẩu, vai trò và refresh token. Nó cấp access token (15 phút) và refresh token xoay vòng. BFF tự kiểm tra chữ ký token nên không phải gọi sang đây ở mỗi request.
- **Order service** hỏi auth-service xem người mua còn hoạt động không trước khi giữ chỗ. Nếu auth-service không trả lời thì đơn vẫn được nhận, vì BFF đã kiểm tra token trước đó.
- **Khi auth-service dừng**: không đăng nhập hay đăng ký được (báo lỗi 503 rõ ràng), còn tìm chuyến và đặt vé của người đã đăng nhập vẫn chạy.
- Mỗi service có database riêng, không service nào đọc bảng của service khác.
- **Java** xử lý đơn theo **Saga** qua Kafka (thanh toán → giữ chỗ → phát hành vé). Tồn kho và ghế nằm trong Redis để chịu tải Flash Sale. Đơn hàng được lưu vào bảng tách theo tháng.
- Log của các service cùng đẩy về **ELK** (Logstash TCP 5044). Chỉ số đẩy về **Prometheus/Grafana**. **Dozzle** xem log container trực tiếp.

## Cấu trúc thư mục

Toàn bộ dự án nằm trong **một repo duy nhất** (monorepo):

```
vetautet/
  apps/
    web/                    Web khách hàng + trang quản trị (Next.js)
    mobile/                 Ứng dụng khách hàng (React Native / Expo Router)
    bff/                    Backend cho web và mobile: REST, chatbot, thông báo, bản dịch (NestJS)
  services/
    auth-service/           Tài khoản, đăng nhập, vai trò, cấp token (NestJS, chỉ gRPC)
    order-service/          Vé, đơn hàng, khuyến mãi: DDD + Saga/Kafka/Redis (Spring Boot, Maven multi-module)
  proto/                    File .proto gốc, chép vào từng service để mỗi bên build độc lập
  deploy/                   Chạy trên EC2: compose, Caddy, script deploy
  infra/terraform/          Hạ tầng AWS
  docs/                     Ảnh chụp giao diện cho README
  .github/workflows/        CI riêng cho từng phần, chỉ chạy khi thư mục tương ứng thay đổi
  docker-compose.yml (+ .dev/.test/.uat/.prod)   Dựng toàn bộ hệ thống ở máy local
```

Tên khi deploy: web là `fe`, BFF là `nestjs`, order-service là `java`, auth-service là `auth` (tên ECR repo và service trong `deploy/docker-compose.yml`).

Lịch sử commit của các repo cũ `vetautet-fe`, `vetautet-nestjs`, `vetautet-java` được giữ nguyên khi gộp. Xem lịch sử một file từ trước khi đổi thư mục bằng `git log --follow <file>`.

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
| BFF (API cho web và mobile) | http://localhost:3002 |
| Java API (gọi thẳng, bỏ qua xác thực, chỉ để debug) | http://localhost:1122 |
| Kibana | http://localhost:5601 |
| Dozzle (log container) | http://localhost:9999 |
| Grafana | http://localhost:3030 (admin/admin) |
| Prometheus | http://localhost:9090 |

### 2. Mobile

```bash
cd apps/mobile
npm install
npx expo start          # bấm a (Android), i (iOS), w (web) hoặc quét QR bằng Expo Go
```

App tự gọi API ở cổng 3002 trên máy đang chạy Metro. Muốn chỉ định địa chỉ khác thì đặt `EXPO_PUBLIC_API_URL`.
Chi tiết xem [apps/mobile/README.md](apps/mobile/README.md).

### 3. Dữ liệu mẫu dịp Tết

DB dev chỉ có vài chuyến cuối tháng 11/2026. Chạy script sau để thêm chuyến 03–06/02/2027:

```bash
docker exec -i vetautet-java-mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" vetautet' < apps/mobile/scripts/seed-tet-trips.sql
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
   (khi chạy NestJS ngoài Docker thì đặt trong `apps/bff/.env.dev`). Không commit file này.
   ```bash
   GEMINI_API_KEY=<key>
   ```
2. Khởi động lại `nestjs`. Lần đầu NestJS tải model embedding (khoảng 120 MB) và tự nạp bộ chính sách mẫu.
3. Bấm **"Hỏi trợ lý"** ở góc phải dưới, thử hỏi
   "Trả vé Tết mất phí bao nhiêu?" hoặc "Có chuyến Sài Gòn đi Hà Nội ngày 04/02/2027 không?".

### 6. Thanh toán sandbox (MoMo, VNPAY)

- **MoMo** chạy được ngay: mặc định dùng tài khoản test công khai của MoMo. Quét QR cần app MoMo bản test; cách dễ nhất là chọn thẻ VISA/Master/JCB và nhập `4111 1111 1111 1111`, NGUYEN VAN A, hạn thẻ bất kỳ còn hiệu lực (ví dụ 12/28), CVC `111`. Thẻ ATM test trong tài liệu MoMo (`9704 0000 0000 0018`) bị sandbox từ chối với mã 1002 (24/12/2026).
- **VNPAY** cần khóa riêng: đăng ký ở [trang merchant test của VNPAY](https://pay.vnpaytest.vn/dev-registration), VNPAY gửi `TmnCode` và `HashSecret` qua email.
  Điền vào `.env` ở thư mục gốc (chạy bằng Docker) hoặc `services/order-service/.env` (chạy Java trực tiếp), rồi khởi động lại Java. Không commit các file này.
  ```bash
  VNPAY_TMN_CODE=<TmnCode>
  VNPAY_HASH_SECRET=<HashSecret>
  ```
  Thẻ test: NCB `9704198526191432198`, NGUYEN VAN A, 07/15, OTP `123456`. API tra cứu và hoàn tiền của VNPAY sandbox trả mã 99 cho mọi request (24/12/2026), nên hai việc này mới kiểm chứng được với MoMo.
- DB tạo trước khi có tính năng này cần chạy `005_payment_attempt.sql` và `006_release_seats.sql` trong `services/order-service/environment/mysql/migrations`.
- `008_seat_hold.sql` (chặn bán trùng ghế giữa các tháng) chạy **hai lần**: trước khi deploy order-service bản mới, và sau khi bản cũ đã tắt hẳn.
- `009_refund_amount.sql` (hoàn tiền trừ phí trả vé) và `010_promotion_limit.sql` (giới hạn số vé khuyến mãi) chạy **trước** khi deploy order-service bản mới.

### 7. Email vé và mã QR

1. `docker compose up -d mailpit`: hộp thư giả, không gửi gì ra ngoài. Đọc thư ở <http://localhost:8025>.
2. Điền vào `apps/bff/.env.dev` rồi khởi động lại NestJS (chạy bằng Docker thì đã có sẵn):
   ```bash
   SMTP_HOST=localhost
   SMTP_PORT=1025
   MAIL_FROM=Vetautet <no-reply@localhost>
   TICKET_QR_SECRET=<chuỗi bất kỳ>
   ```
3. Thanh toán một đơn, thư có mã QR tới ngay khi đơn hoàn tất. Gửi thật thì thay bằng SMTP thật, xem [deploy/README.md](deploy/README.md).

## Chi tiết kỹ thuật

<details>
<summary><b>Email vé, mã QR và trả vé</b></summary>

- **Email vé**: gửi khi có `ORDER_COMPLETED`, không phải `ORDER_PAID`, vì lúc `ORDER_PAID` vé chưa phát hành. BFF nhận sự kiện từ Kafka, xếp vào hàng đợi `customer-email` (pg-boss, thử lại khoảng nửa ngày) rồi gửi qua SMTP. Bảng `customer_email` ghi thư đã gửi, nên sự kiện đến hai lần vẫn chỉ gửi một thư.
- **Người nhận**: email nhập khi đặt vé; nếu khách nhập số điện thoại thì dùng email của tài khoản. Không có cả hai thì không gửi.
- **Mã QR**: mỗi hành khách một mã `VT1.<mã đơn>.<số thứ tự>.<chữ ký>`, không chứa thông tin cá nhân. Nhân viên (vai trò STAFF hoặc ADMIN) quét ở mục Tài khoản → Soát vé trên mobile. Vé đã trả, đã đổi hoặc đã dùng thì mã không còn hợp lệ, và chỉ xác nhận lên tàu được từ 24 giờ trước giờ chạy tới giờ tàu đến nơi.
- **Đổi vé**: tạo một đơn mới nối với đơn cũ. Vé cũ chỉ mất hiệu lực khi đơn mới đã thanh toán, nên bỏ dở thì khách không mất gì. Điều kiện: trước giờ chạy ít nhất 24 giờ, cùng tuyến, mỗi vé một lần, không áp dụng dịp cao điểm Tết.
- **Trả vé** (cả đơn hoặc vài vé): `GET /orders/:orderNumber/cancellation` báo phí và số tiền hoàn, `POST /orders/:orderNumber/cancel` thực hiện. Phí theo `RefundPolicy`, khớp với [chính sách](apps/bff/knowledge/policies/doi-tra-ve.md); ngày cao điểm Tết ở `vetautet.refund` trong `application.yml`. Đơn chuyển `CANCELLED` ngay, saga chạy ngược: huỷ vé, trả ghế, rồi hoàn tiền.

</details>

<details>
<summary><b>Thanh toán qua MoMo và VNPAY</b></summary>

```
bấm thanh toán ─► BFF ─► Java: lưu payment_attempt, tạo link ─► khách trả tiền trên trang MoMo/VNPAY
                                                                    │
      IPN (máy chủ gọi máy chủ) ──► /payments/{momo,vnpay}/ipn ─────┤
      Trình duyệt quay về (có ký) ─► /payments/{momo,vnpay}/return ─┤ cái nào tới trước cũng được
      Job hỏi lại cổng mỗi 30 giây ─────────────────────────────────┘
                                                                    ▼
              Java kiểm tra chữ ký + số tiền ─► đánh dấu đã trả và mở Saga (cùng một transaction)
```

- Đơn vẫn ở `CREATED` và giữ chỗ trong lúc khách ở trang thanh toán. Hủy hoặc trả lỗi thì chọn lại cách khác được.
- Một giao dịch chỉ được ghi nhận một lần dù IPN gửi lặp. Máy local không nhận được IPN nên dựa vào lần quay về và job hỏi lại.
- Trước khi cho đơn hết hạn, Java hỏi cổng thanh toán lần cuối. Tiền tới sau khi đơn đã đóng, hoặc khách trả hai lần, sẽ được hoàn tự động và thử lại tới khi cổng chấp nhận.
- Cổng test của MoMo chỉ nhận kết nối từ Việt Nam, nên bản deploy (AWS Mumbai) tắt MoMo bằng `PAYMENT_DISABLED_METHODS` của BFF.
- BFF chỉ đưa khách quay về những địa chỉ trong `PAYMENT_RETURN_TARGETS`.
- Thêm cổng khác: viết một lớp `OnlinePaymentProvider` trong `vetautet-infrastructure`, và thêm tên cổng vào `PaymentCallbackController` của BFF.
</details>

<details>
<summary><b>Trợ lý chatbot: Graph RAG + Gemini function calling</b></summary>

```
FE widget ──POST /chat/conversations/:id/messages (SSE)──► nestjs ChatService ◄──stream──► Gemini (function calling)
                                                              │  model gọi tool, nestjs chạy rồi gửi kết quả lại
             ┌────────────────────────┬──────────────────────┼───────────────────────┐
     search_knowledge          search_trips / price_calendar  my_orders / get_order   list_stations / list_promotions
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
- Cấu hình trong `apps/bff/.env.dev`: `GEMINI_API_KEY`, `GEMINI_MODEL` (mặc định `gemini-3.5-flash-lite`),
  `GEMINI_FALLBACK_MODEL` (dùng khi model chính báo quá tải).
- Tool đơn hàng lấy user từ JWT, không từ câu chữ của model, nên không thể xem đơn người khác.
- API chat nhận cả khách chưa đăng nhập: không có tool đơn hàng, giới hạn 30 câu hỏi mỗi 10 phút cho mỗi IP
  (`CHAT_GUEST_LIMIT`).
- `npm run kg:eval` đo truy hồi trên bộ câu hỏi mẫu (không cần DB hay API key). Hiện tại: Graph RAG
  đúng ở vị trí đầu 87%, top 4 là 100%; chỉ tìm theo vector là 79% và 97%.
- Chi tiết cách viết tài liệu: [apps/bff/knowledge/README.md](apps/bff/knowledge/README.md).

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

- Sự kiện: `ORDER_PLACED`, `ORDER_PAYMENT_SUBMITTED`, `ORDER_PAID`, `ORDER_COMPLETED` (vé đã phát hành), `ORDER_CANCELLED` (kèm lý do: saga bồi hoàn xong, hoặc `CUSTOMER_RETURN` khi khách trả vé), `ORDER_EXPIRED` (quá hạn thanh toán). Java phát chúng ở đúng nơi trạng thái thay đổi (`OrderTransactionalWriter`, `OrderSagaCoordinator`) qua outbox, nên không mất sự kiện khi một service chết giữa chừng.
- Kafka và outbox giao *ít nhất một lần*; trùng lặp bị chặn bởi `singletonKey` của pg-boss và `event_key = TYPE:orderNumber` của bảng `admin_notification`.
- Kafka dùng một consumer group cho mọi replica nestjs (mỗi sự kiện vào hàng đợi một lần); `pg_notify` mới là bước phát tới SSE của *mọi* replica.
- Java nén Kafka bằng LZ4; nestjs đăng ký codec LZ4 (`kafka-lz4.codec.ts`) vì kafkajs không tự đọc được. Địa chỉ broker: `KAFKA_BROKERS`.
- Code: `services/order-service/.../application/messaging/OrderEvent*.java`, `apps/bff/src/notification/`, phía FE `apps/web/src/lib/sse-client.ts`, `apps/web/src/context/admin-notifications-context.tsx`, `apps/web/src/components/admin/`.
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

- **Backend (BFF)**: chuỗi dịch nằm trong bảng `i18n_message` (`msg_key`, `locale`, `value`) trong Postgres của BFF. Giá trị mặc định trong `apps/bff/src/i18n/i18n.seed.ts` chỉ được thêm khi còn thiếu, nên bản đã sửa không bị ghi đè khi khởi động lại. Chuỗi được đọc từ cache trong bộ nhớ (nạp lại mỗi 60 giây và sau mỗi lần sửa).
  - Ngôn ngữ của mỗi request: `?lang=en` > `X-Lang` > `Accept-Language` > `vi`.
  - Ném key thay vì câu chữ: `throw new NotFoundException('user.not_found')`, hoặc `new AppException(HttpStatus.BAD_REQUEST, 'user.username_taken', { username })` khi cần tham số. `I18nExceptionFilter` trả về `{ statusCode, error, code, message, errors? }`, trong đó `message` đã dịch và `code` là key cố định.
  - Validation: thêm `V` vào decorator của class-validator (`@MinLength(8, V)`) để có thông báo như "Mật khẩu phải có ít nhất 8 ký tự".
  - Lỗi nghiệp vụ của Java (`failureCode`) map sang `order.failure.<CODE>`; mã trạng thái gRPC map sang `grpc.*`.
  - API/UI quản trị: `GET /admin/i18n/messages?q=`, `PUT /admin/i18n/messages/:key`, `POST /admin/i18n/reload`, trang `/admin/i18n`.
- **Web**: từ điển có kiểu ở `apps/web/src/i18n/messages/{vi,en}/<namespace>.ts` (vi là bản gốc; en được kiểm tra kiểu theo vi nên thiếu key sẽ lỗi build). Nút chuyển VI/EN lưu cookie, và mọi API call đều gửi `Accept-Language`.
- **Mobile**: tiếng Việt và tiếng Anh, từ điển ở `apps/mobile/src/lib/messages.ts`.
</details>

<details>
<summary><b>Môi trường và CI/CD</b></summary>

`docker compose -f docker-compose.yml -f docker-compose.<env>.yml up -d` với `dev` / `test` / `uat` / `prod`.

Mỗi phần có workflow riêng trong `.github/workflows/` (`web.yml`, `bff.yml`, `auth-service.yml`, `order-service.yml`, `mobile.yml`), build và test ở PR và push có sửa thư mục của phần đó:
- Push lên `develop`, `release/*`, `main` hoặc tag `v*`: build image và đẩy lên Amazon ECR (đăng nhập AWS bằng OIDC, không lưu khoá).
- Push lên `main`: máy EC2 chuyển sang image vừa đẩy, ra lệnh qua SSM nên không mở cổng SSH. Xem [deploy/README.md](deploy/README.md).

Riêng mobile chỉ chạy typecheck và lint. Hạ tầng AWS nằm ở [infra/terraform](infra/terraform/README.md).
</details>

<details>
<summary><b>Những chỗ đơn giản hoá có chủ đích</b></summary>

- `proto/*.proto` được chép vào từng service (`apps/bff`, `services/auth-service`, `services/order-service`) thay vì dùng chung qua registry. Khi đổi contract phải cập nhật mọi bản.
- Thanh toán chạy với **sandbox** của MoMo và VNPAY. Tiền mặt luôn là giả lập (báo thành công ngay); VNPAY và thẻ cũng giả lập khi chưa có khóa, xem [Thanh toán sandbox](#6-thanh-toán-sandbox-momo-vnpay).
- Web lưu refresh token trong `localStorage`, không dùng httpOnly cookie. Đủ cho phạm vi dự án, chưa đạt chuẩn production. Mobile lưu token trong SecureStore.
- `uat`/`prod` đặt `DB_SYNCHRONIZE=false` cho auth-service nhưng dự án chưa có migration TypeORM. Cần thêm migration trước khi triển khai thật.
- Khuyến mãi giới hạn được số vé cho cả chương trình, chưa giới hạn riêng từng khách hay từng hạng ghế, và chưa thống kê doanh số riêng của từng chương trình.
- Số chỗ và tên hạng ghế của một chuyến không sửa được sau khi mở bán. Muốn thay đổi thì huỷ chuyến rồi tạo chuyến mới.
- Bộ đếm giới hạn gọi API nằm trong bộ nhớ của BFF: chạy nhiều bản BFF thì mỗi bản đếm riêng.
- `orderDate`/`paymentDeadline` được trả về dạng giờ không kèm múi giờ (theo múi giờ của JVM). Mobile tự suy ra độ lệch để hiển thị hạn giữ chỗ đúng giờ.
</details>
