# Nền tảng đặt vé sự kiện — Vé Sự Kiện

Ứng dụng web cho phép nhiều nhà tổ chức tạo sự kiện và bán vé theo hạng vé; người mua giữ chỗ, thanh toán VNPay sandbox, nhận vé QR; nhà tổ chức check-in và xem thống kê. Số vé còn lại được cập nhật trực tiếp qua Socket.IO. Đặc tả đầy đủ nằm ở [SPEC.md](SPEC.md).

## Hai mốc kỹ thuật

- **Giữ vé tạm 10 phút, chống bán vượt**: trừ vé bằng transaction và câu lệnh `UPDATE ... WHERE available >= :qty`; đơn quá hạn hoặc thanh toán thất bại trả vé về kho đúng một lần.
- **Cập nhật số vé trực tiếp**: trang chi tiết sự kiện tham gia phòng Socket.IO `event:{id}`, nhận sự kiện `availability` sau mỗi lần số vé thay đổi và tải lại số liệu qua REST khi kết nối lại.

## Công nghệ

- **Frontend**: React 19, Vite, Ant Design, React Router, TanStack Query, Socket.IO client, `qrcode.react`, `html5-qrcode`
- **Backend**: Node.js 24, Express 5, Prisma 7.10.1, PostgreSQL 17, Socket.IO, zod, bcrypt, jsonwebtoken, multer
- **Chạy và kiểm thử**: Docker Compose, Vitest, Supertest, oxlint

## Chạy nhanh từ thư mục vừa clone

Cần cài **Docker Desktop** (hoặc Docker Engine kèm Docker Compose v2) và đang chạy. Từ thư mục gốc của kho:

```bash
cp .env.example .env
docker compose up --build -d --wait
docker compose exec server npm run seed
```

Mở **http://localhost:8080**.

- Lệnh 2 dựng `db`, `server`, `client`; container `server` tự chạy migration và seed rồi báo healthy, lệnh `--wait` chờ tới lúc đó.
- Lệnh 3 chạy lại seed (an toàn, chạy nhiều lần không tạo trùng) và in ra tài khoản/dữ liệu mẫu. Nếu không cần đổi cấu hình, có thể bỏ lệnh 1 và dùng giá trị mặc định trong `docker-compose.yml`.
- Sửa `.env` trước lệnh 2 nếu muốn đổi cổng, mật khẩu admin hoặc điền thông tin VNPay sandbox.

### Tài khoản mẫu

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị viên | `admin@ticket.local` | `admin123456` (theo `ADMIN_EMAIL` / `ADMIN_PASSWORD` trong `.env`) |
| Nhà tổ chức | `organizer@ticket.local` | `demo123456` |
| Người mua A | `buyer@ticket.local` | `demo123456` |
| Người mua B | `buyer2@ticket.local` | `demo123456` |

`demo123456` là mật khẩu công khai chỉ dành cho dữ liệu demo; không dùng cho môi trường thật.

### Dữ liệu mẫu

Seed tạo 5 sự kiện ở đủ bốn trạng thái và một vé đã thanh toán để demo ngay trang **Vé của tôi** và check-in mà không cần cấu hình VNPay:

| Sự kiện | Trạng thái | Điểm đáng chú ý |
|---|---|---|
| Đêm nhạc mùa đông 2026 | Đã duyệt | Đang mở bán; VIP còn đúng **1 vé** để demo tranh vé cuối; Thường còn 39/40 vé; `buyer@ticket.local` đã có 1 vé Thường đã thanh toán |
| Workshop nhiếp ảnh sinh viên | Đã duyệt | Vé chưa mở bán (mở bán sau 2 ngày) |
| Hội thảo khởi nghiệp cho sinh viên | Bản nháp | Để demo sửa, thêm/xoá hạng vé, gửi duyệt |
| Cuộc thi tranh biện liên trường | Chờ duyệt | Để admin duyệt hoặc từ chối |
| Đêm hài độc thoại mở màn | Bị từ chối | Có sẵn lý do từ chối để nhà tổ chức sửa và gửi duyệt lại |

Kịch bản thao tác từng bước: [docs/demo-script.md](docs/demo-script.md).

### Làm lại dữ liệu demo từ đầu

Kịch bản demo có thể lặp lại mà không cần reset nếu chỉ huỷ đơn giữ chỗ. Khi muốn xoá sạch cơ sở dữ liệu và ảnh tải lên rồi bắt đầu lại:

```bash
docker compose down -v
docker compose up --build -d --wait
docker compose exec server npm run seed
```

`docker compose down -v` xoá volume dữ liệu PostgreSQL và ảnh bìa; chỉ dùng khi muốn reset demo.

## Thanh toán VNPay sandbox

Điền `VNP_TMN_CODE` và `VNP_HASH_SECRET` lấy từ email đăng ký merchant sandbox vào `.env` trước khi chạy `docker compose up --build -d --wait`:

```dotenv
VNP_TMN_CODE=...
VNP_HASH_SECRET=...
```

- Trong Docker Compose, `APP_URL` tự đặt thành `http://localhost:${WEB_PORT:-8080}` để VNPay chuyển trình duyệt về `/api/payments/vnpay/return`.
- Khi chạy dev bằng Vite, đặt `APP_URL=http://localhost:5173`.
- Chưa có thông tin VNPay thì nút **Thanh toán qua VNPay** sẽ báo lỗi cấu hình; các luồng khác vẫn demo được bằng vé Thường đã seed sẵn. Luồng IPN cần URL công khai (ví dụ ngrok); Return URL đủ cho buổi demo cục bộ.

## Phát triển không dùng Docker cho server/client

Vẫn dùng PostgreSQL từ Docker Compose:

```bash
docker compose up -d db
cp .env.example server/.env
```

Sau đó ở hai terminal:

```bash
cd server
npm install
npx prisma migrate deploy
npm run seed
npm run dev
```

```bash
cd client
npm install
npm run dev
```

Mở **http://localhost:5173** (Vite chuyển `/api`, `/uploads`, `/socket.io` sang API ở cổng 3000).

## Tài liệu API (OpenAPI + Swagger UI)

Đặc tả OpenAPI cho đủ 30 API nằm ở [server/docs/openapi.yaml](server/docs/openapi.yaml). Khi chạy server ngoài production (ví dụ `cd server && npm run dev`), giao diện Swagger UI mở tại:

- **http://localhost:3000/api/docs** — xem và thử gọi API; bản YAML máy đọc được ở `/api/docs/openapi.yaml`.
- Muốn thử API cần đăng nhập, gọi `POST /api/auth/login` trong Swagger UI trước; trình duyệt tự gửi cookie phiên `token` cho các lần gọi sau.
- Tài liệu **tắt mặc định trong production** (`NODE_ENV=production`, gồm bản Docker và Render). Muốn xem trong Docker Compose, đặt `DOCS_ENABLED=true` trong `.env` (hoặc thêm biến này cho dịch vụ `server`) rồi chạy lại `docker compose up -d server`; chỉ nên bật khi demo nội bộ.

## Kiểm thử và lint

Cần cơ sở dữ liệu đang chạy (`docker compose up -d db`). Server tự tạo và dùng cơ sở dữ liệu riêng `ticket_test`, không đụng dữ liệu demo.

```bash
cd server && npm test
cd server && npm run lint
cd client && npm test
cd client && npm run lint
```

Kiểm tra riêng phần phân quyền và các luồng trọng tâm:

```bash
cd server && npm test -- authorization
cd server && npm test -- orders
cd server && npm test -- realtime
```

## Triển khai online bằng Render

Kho đã có [render.yaml](render.yaml) (Blueprint) gồm PostgreSQL, API Docker và web Docker (nginx chuyển `/api` và `/socket.io` sang API). Các bước:

1. Đẩy kho lên GitHub rồi tạo **Blueprint** mới trên Render, trỏ tới kho.
2. Điền các biến `sync: false` khi Render hỏi: `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `VNP_TMN_CODE`, `VNP_HASH_SECRET`. Không đưa bí mật vào mã nguồn hay `render.yaml`.
3. Đổi đồng bộ ba tên/URL `it4409-ticket-*` trong `render.yaml` nếu Render báo tên đã dùng.
4. Container API tự chạy migration và seed khi khởi động; đăng nhập bằng tài khoản admin đã cấu hình để duyệt sự kiện.

## Cấu trúc thư mục

```text
client/                 Ứng dụng React (Vite, Ant Design)
  src/pages/            Mỗi màn hình một file
  src/components/       Thành phần dùng chung
  src/api/              Gọi REST API và Socket.IO
server/                 API Express
  docs/                 Đặc tả OpenAPI (openapi.yaml)
  prisma/               schema.prisma, migrations, seed.js
  src/modules/          identity, events, orders, payments, tickets, realtime
  src/middleware/       xác thực, phân quyền, xử lý lỗi
  src/jobs/             Tác vụ quét đơn giữ chỗ hết hạn
  tests/                Kiểm thử tích hợp
docs/                   Đặc tả ý định, kịch bản demo
docker-compose.yml      Chạy cục bộ ba dịch vụ db, server, client
render.yaml             Blueprint triển khai Render
SPEC.md                 Đặc tả kỹ thuật đầy đủ
```
