# vetautet (ddd-project)

Kiến trúc dự án xem tại [ARCHITECTURE.md](ARCHITECTURE.md).

## Yêu cầu

- Docker Desktop (đang chạy)
- [mise](https://mise.jdx.dev/) — tự cài Java 17 và Maven 3.9.16 theo `mise.toml`:
  ```powershell
  mise install
  ```
- Git for Windows (dùng Git Bash để chạy `start.sh`)

## Chạy nhanh bằng `start.sh`

Script sẽ: bật MySQL / Redis / Kafka bằng Docker → đợi các cổng sẵn sàng → build Maven → chạy app.

**PowerShell** (tại thư mục gốc dự án):

```powershell
mise exec -- "C:\Program Files\Git\bin\bash.exe" ./start.sh
```

**Git Bash**:

```bash
cd /d/ddd-project
mise exec -- ./start.sh
```

> Không gõ `./start.sh` trực tiếp trong PowerShell (sẽ mở cửa sổ Git Bash rồi đóng ngay),
> và không dùng `bash ./start.sh` (lệnh `bash` trong PowerShell là WSL).

### Tham số

```bash
./start.sh                          # docker + build + run (port mặc định 1122)
./start.sh --skip-docker            # hạ tầng đã chạy sẵn, chỉ build + run
./start.sh --skip-build             # đã có jar, bỏ qua build
./start.sh --skip-docker --skip-build
./start.sh -- --server.port=1123 --vetautet.kafka.group-prefix=dev-local
                                    # phần sau -- được truyền vào app
```

## Chạy thủ công

### 1. Hạ tầng (Docker)

```powershell
# Chỉ những gì app cần
docker compose -f environment/docker-compose-dev.yml up -d mysql redis kafka

# Toàn bộ (thêm Prometheus, Grafana, ELK, exporters — tốn RAM)
docker compose -f environment/docker-compose-dev.yml up -d

# Trạng thái / log
docker compose -f environment/docker-compose-dev.yml ps
docker compose -f environment/docker-compose-dev.yml logs -f kafka

# Tắt
docker compose -f environment/docker-compose-dev.yml down
```

### 2. Build và chạy app

```powershell
mise exec -- mvn clean package -DskipTests
mise exec -- java -jar (Get-ChildItem vetautet-start/target/vetautet-start-*.jar -Exclude *original*)[0].FullName
```

### Redis master-slave + Sentinel (tuỳ chọn)

Bật master trước, vì Sentinel dùng network `redis-master_default` do master tạo ra:

```powershell
docker compose -f redis/redis-master/docker-compose-master.yml up -d
docker compose -f redis/redis-sentinel/docker-compose-sentinel.yml up -d
```

## Cổng dịch vụ

| Dịch vụ        | Địa chỉ                 | Ghi chú                                   |
|----------------|-------------------------|-------------------------------------------|
| App            | `localhost:1122`        |                                           |
| MySQL          | `localhost:3316`        | `root` / `root1234`, database `vetautet`  |
| Redis          | `localhost:6319`        |                                           |
| Kafka          | `localhost:9092`        | KRaft, tắt auto-create topic              |
| Prometheus     | `localhost:9090`        |                                           |
| Grafana        | `localhost:3000`        | `admin` / `admin`                         |
| Elasticsearch  | `localhost:9200`        |                                           |
| Kibana         | `localhost:5601`        |                                           |
| Redis master   | `localhost:6379`        | slave: `6380`, `6381`                     |
| Redis Sentinel | `localhost:26379`       | `26380`, `26381`                          |

## Lưu ý

- Lần đầu MySQL chạy script trong `environment/mysql/init`. Dữ liệu lưu ở `environment/data/db_data` — xoá thư mục này để khởi tạo lại DB.
- Kafka tắt auto-create topic; app tự khai báo topic khi khởi động, nên Kafka phải chạy trước app.
- Nếu PATH hệ thống có Java 8 đứng trước mise, `java` có thể ra bản 8. `start.sh` đã dùng `$JAVA_HOME/bin/java` để tránh việc này.
