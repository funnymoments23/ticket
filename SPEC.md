# Spec: Nền tảng đặt vé sự kiện — V1

Trạng thái: đã duyệt ngày 2026-12-02. Nguồn: [docs/intent/ticket-booking.md](docs/intent/ticket-booking.md).

## 1. Mục tiêu

Một nền tảng web cho phép nhiều nhà tổ chức tự tạo sự kiện và bán vé theo hạng vé, người mua đặt và thanh toán online, nhận vé QR và được check-in tại sự kiện. Đây là bài tập lớn môn "Công nghệ web và dịch vụ trực tuyến" kỳ 20261, nhóm 4 người (một người viết toàn bộ mã, ba người lo báo cáo và thuyết trình), mốc tự đặt cho phần mã là 22/12/2026. Bên cạnh bản chạy cục bộ bằng Docker Compose, sản phẩm được triển khai online công khai qua HTTPS để giảng viên và người dùng truy cập, kiểm thử mà không cần cài đặt.

Điểm nhấn kỹ thuật: giữ vé tạm 10 phút có hết hạn, chống bán vượt bằng transaction, số vé còn lại cập nhật trực tiếp qua WebSocket, thanh toán qua sandbox VNPay.

### Vai trò và việc mỗi vai trò làm được

| Vai trò | Làm được |
|---|---|
| Khách (chưa đăng nhập) | Xem danh sách và chi tiết sự kiện đã duyệt, xem số vé còn lại. |
| Người mua (`BUYER`) | Mọi thứ của khách, cộng: đặt vé, thanh toán, xem đơn và vé QR của mình. |
| Nhà tổ chức (`ORGANIZER`) | Tạo/sửa sự kiện và hạng vé của mình, gửi duyệt, xem đơn và thống kê, check-in vé của sự kiện mình. |
| Admin (`ADMIN`) | Xem sự kiện chờ duyệt, duyệt hoặc từ chối kèm lý do. |

Nhà tổ chức chỉ thao tác được trên sự kiện do chính mình tạo. Tài khoản admin được tạo sẵn bằng seed, không đăng ký qua giao diện.

## 2. Giả định

Các điểm dưới đây chưa được hỏi trong buổi phỏng vấn, tôi tự chọn mặc định. Sửa điểm nào thì sửa trực tiếp ở đây trước khi duyệt.

1. Ngôn ngữ là JavaScript (ES modules) ở cả hai phía, không dùng TypeScript. (Đã xác nhận.)
2. Truy cập cơ sở dữ liệu bằng Prisma (schema và migration), riêng câu lệnh trừ vé dùng SQL thô. (Đã xác nhận.)
3. Đăng nhập bằng email và mật khẩu, phiên là JWT đặt trong cookie `httpOnly`. Không có đăng nhập Google, không có quên mật khẩu.
4. Người dùng chọn vai trò người mua hoặc nhà tổ chức khi đăng ký. Nhà tổ chức không cần admin duyệt tài khoản; admin chỉ duyệt từng sự kiện.
5. Phải đăng nhập mới đặt được vé.
6. Một đơn thuộc về một sự kiện, có thể gồm nhiều hạng vé, tối đa 10 vé mỗi đơn. Mỗi người chỉ có một đơn đang giữ chỗ cho mỗi sự kiện.
7. Giá vé là số nguyên VND, tối thiểu 10.000đ. Không có vé miễn phí.
8. Sau khi sự kiện được duyệt, nhà tổ chức không sửa được giá và không giảm được số lượng vé; chỉ sửa được mô tả và tăng số lượng.
9. Vé được xem trên trang "Vé của tôi". Không gửi vé qua email.
10. Nhà tổ chức check-in bằng chính tài khoản của mình, quét QR bằng camera trên trình duyệt hoặc nhập mã tay. Không có tài khoản nhân viên riêng.
11. Ảnh bìa sự kiện tải lên và lưu trên ổ đĩa của server (volume Docker).
12. Giao diện tiếng Việt, thời gian lưu UTC và hiển thị theo giờ Việt Nam.
13. Bản demo online chạy trên hạ tầng có địa chỉ công khai qua HTTPS, truy cập được từ mạng ngoài và điện thoại, duy trì ít nhất đến hết thời gian bảo vệ. Cấu hình và bí mật truyền qua biến môi trường, không đưa vào mã nguồn hay ảnh Docker; dữ liệu trên môi trường triển khai là dữ liệu giả lập riêng cho demo.

## 3. Bản đồ module

Một spec cho cả hệ thống, chia thành sáu module. Mũi tên phụ thuộc chỉ đi một chiều.

| Module | Trách nhiệm | Phụ thuộc |
|---|---|---|
| `identity` | Đăng ký, đăng nhập, phiên, kiểm tra vai trò | — |
| `events` | Sự kiện, hạng vé, quy trình duyệt, danh sách công khai | `identity` |
| `orders` | Giữ vé tạm, hết hạn, chống bán vượt | `events` |
| `payments` | Tạo URL thanh toán VNPay, xử lý kết quả trả về | `orders` |
| `tickets` | Phát hành vé QR, check-in, thống kê cho nhà tổ chức | `orders` |
| `realtime` | Đẩy số vé còn lại qua WebSocket | `orders` |

Thứ tự dựng: `identity` → `events` → `orders` → `payments` → `tickets` → `realtime`.

## 4. Công nghệ

| Phần | Lựa chọn |
|---|---|
| Frontend | React 19, Vite, Ant Design, React Router, TanStack Query, `socket.io-client`, `qrcode.react`, `html5-qrcode` |
| Backend | Node.js 24 LTS, Express 5, Prisma 7.10.1 (ghim cứng, dùng `@prisma/adapter-pg`), Socket.IO, `zod` (kiểm tra đầu vào), `bcrypt`, `jsonwebtoken`, `multer` |
| Cơ sở dữ liệu | PostgreSQL 17 |
| Thanh toán | VNPay sandbox (phiên bản API 2.1.0, chữ ký HMAC-SHA512) |
| Kiểm thử | Vitest, Supertest |
| Lint | oxlint (khung Vite sinh sẵn, dùng chung cho cả server) |
| Chạy | Docker Compose: `db`, `server`, `client` |

Số phiên bản cụ thể chốt khi khởi tạo dự án, lấy bản ổn định mới nhất tại thời điểm đó.

## 5. Mô hình dữ liệu

Khoá chính là số nguyên tự tăng. Mọi bảng có `created_at`; bảng nào sửa được thì có `updated_at`.

**`users`**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `email` | text, unique | Lưu chữ thường |
| `password_hash` | text | bcrypt |
| `full_name` | text | |
| `role` | enum | `BUYER`, `ORGANIZER`, `ADMIN` |
| `organization_name` | text, null | Chỉ với nhà tổ chức |

**`events`**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `organizer_id` | fk → users | |
| `title`, `description`, `venue` | text | |
| `banner_url` | text, null | |
| `start_at`, `end_at` | timestamptz | `end_at` > `start_at` |
| `status` | enum | `DRAFT`, `PENDING_REVIEW`, `APPROVED`, `REJECTED` |
| `reject_reason` | text, null | |
| `reviewed_by`, `reviewed_at` | fk → users, timestamptz, null | |

**`ticket_types`**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `event_id` | fk → events | |
| `name` | text | Ví dụ "VIP", "Thường" |
| `price` | integer | VND, ≥ 10.000 |
| `quantity_total` | integer | > 0 |
| `available` | integer | `CHECK (available >= 0 AND available <= quantity_total)` |
| `sale_start_at`, `sale_end_at` | timestamptz, null | Bỏ trống thì bán từ lúc duyệt đến lúc sự kiện bắt đầu |

**`orders`**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `code` | text, unique | Mã đơn, dùng làm `vnp_TxnRef` |
| `user_id`, `event_id` | fk | |
| `status` | enum | `PENDING`, `PAID`, `EXPIRED`, `CANCELLED`, `LATE_PAYMENT` |
| `total_amount` | integer | VND, chốt lúc tạo đơn |
| `expires_at` | timestamptz | Lúc tạo + 10 phút |
| `paid_at` | timestamptz, null | |

Chỉ mục unique một phần trên (`user_id`, `event_id`) với điều kiện `status = 'PENDING'` để đảm bảo giả định 6.

**`order_items`**: `order_id`, `ticket_type_id`, `quantity`, `unit_price` (giá chốt lúc đặt).

**`payments`**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `order_id` | fk → orders | |
| `provider` | text | `VNPAY` |
| `amount` | integer | |
| `status` | enum | `SUCCESS`, `FAILED` |
| `provider_txn_no` | text, unique, null | `vnp_TransactionNo`, chống ghi trùng |
| `response_code` | text | `vnp_ResponseCode` |
| `raw_payload` | jsonb | Toàn bộ tham số VNPay trả về |

**`tickets`**

| Cột | Kiểu | Ghi chú |
|---|---|---|
| `code` | text, unique | Chuỗi ngẫu nhiên 128 bit, là nội dung mã QR |
| `order_id`, `ticket_type_id`, `event_id` | fk | |
| `checked_in_at` | timestamptz, null | |
| `checked_in_by` | fk → users, null | |

## 6. Luồng nghiệp vụ chính

### 6.1. Vòng đời sự kiện

`DRAFT` → (nhà tổ chức gửi duyệt) → `PENDING_REVIEW` → (admin) → `APPROVED` hoặc `REJECTED`.

- Gửi duyệt cần ít nhất một hạng vé và `start_at` ở tương lai; thiếu thì trả `409 INVALID_STATE`. Gửi duyệt xoá lý do từ chối cũ.
- Admin chỉ duyệt hoặc từ chối được sự kiện đang `PENDING_REVIEW`; trạng thái khác trả `409 INVALID_STATE`. Từ chối bắt buộc kèm lý do (tối đa 500 ký tự). Sự kiện đã qua thời gian bắt đầu thì không duyệt được, chỉ từ chối được.
- Duyệt và từ chối cùng lúc thì chỉ yêu cầu đến trước thành công.
- Admin không xem được bản nháp: danh sách của admin chỉ lọc theo `PENDING_REVIEW`, `APPROVED`, `REJECTED`.
- Sự kiện `REJECTED` sửa được và gửi duyệt lại.
- Chỉ sự kiện `APPROVED` mới hiện công khai và mới đặt vé được.
- Quyền sửa theo trạng thái: `DRAFT` và `REJECTED` sửa được mọi trường; `PENDING_REVIEW` khoá hoàn toàn, kể cả ảnh bìa; `APPROVED` chỉ sửa được mô tả và ảnh bìa. Sửa trường bị khoá trả `409 INVALID_STATE`.
- Thời gian bắt đầu phải ở tương lai khi tạo hoặc khi đổi.
- Sự kiện của nhà tổ chức khác trả `404`, như thể không tồn tại.

Hạng vé theo trạng thái sự kiện:

| Trạng thái sự kiện | Thêm | Sửa | Xoá |
|---|---|---|---|
| `DRAFT`, `REJECTED` | Được | Mọi trường | Được |
| `PENDING_REVIEW` | Không | Không | Không |
| `APPROVED` | Không | Chỉ tăng số lượng | Không |

- Tăng số lượng thì số vé còn lại tăng đúng phần chênh; số vé đã bán hoặc đang được giữ không đổi.
- Tên hạng vé không trùng nhau trong cùng một sự kiện (không phân biệt hoa thường). Mỗi sự kiện tối đa 20 hạng vé.
- Giá từ 10.000đ đến 100.000.000đ; số lượng từ 1 đến 100.000.
- Thời gian mở bán và đóng bán đều không bắt buộc; nếu có cả hai thì đóng bán phải sau mở bán.
- `GET /organizer/events/:id` trả kèm danh sách hạng vé trong `event.ticketTypes`.

Tình trạng bán của một hạng vé (`saleState`), tính ở `server/src/modules/events/sale-window.js` và dùng chung cho trang công khai lẫn việc đặt vé:

| `saleState` | Khi nào |
|---|---|
| `NOT_STARTED` | Chưa tới thời gian mở bán |
| `ON_SALE` | Trong thời gian bán và còn vé |
| `SOLD_OUT` | Trong thời gian bán nhưng hết vé |
| `ENDED` | Đã qua thời gian đóng bán |

Không đặt thời gian đóng bán thì đóng bán lúc sự kiện bắt đầu. Thời gian đóng bán không bao giờ muộn hơn lúc sự kiện kết thúc.

Trang công khai chỉ trả những trường được liệt kê tường minh: không có email nhà tổ chức, lý do từ chối hay tổng số vé phát hành.

### 6.2. Giữ vé tạm và chống bán vượt

1. Người mua gửi `POST /api/orders` với danh sách hạng vé và số lượng.
2. Trong một transaction, với từng hạng vé (xếp theo `id` tăng dần để tránh deadlock), server chạy:
   ```sql
   UPDATE ticket_types
      SET available = available - :qty
    WHERE id = :id AND event_id = :eventId AND available >= :qty;
   ```
   Nếu có dòng nào không cập nhật được, cả transaction bị huỷ và trả `409 SOLD_OUT`.
3. Cùng transaction đó tạo đơn `PENDING` với `expires_at = now() + 10 phút`.
4. Sau khi commit, module `realtime` phát số vé còn lại mới.

Vé được trả về kho trong ba trường hợp: người mua tự huỷ đơn đang giữ, đơn hết hạn, hoặc VNPay báo thanh toán thất bại. Cả ba đều chạy trong transaction có điều kiện `WHERE status = 'PENDING'`, nên không thể trả vé hai lần và không tranh chấp với luồng thanh toán.

Chi tiết của `POST /api/orders`:

- Thân yêu cầu: `{ "eventId": 1, "items": [{ "ticketTypeId": 3, "quantity": 2 }] }`. Mỗi hạng vé chỉ xuất hiện một lần; tổng số vé từ 1 đến 10. Trả `201` kèm `{ order }`.
- Sự kiện chưa duyệt, hoặc hạng vé không thuộc sự kiện, trả `404 NOT_FOUND`.
- Hạng vé chưa mở bán hoặc đã đóng bán (`saleState` là `NOT_STARTED` hoặc `ENDED`) trả `409 INVALID_STATE`.
- Đã có đơn `PENDING` còn hạn cho cùng sự kiện thì trả `409 HOLD_EXISTS`. Đơn `PENDING` đã quá hạn mà tác vụ nền chưa kịp quét được chuyển `EXPIRED` ngay lúc này, nên không chặn đơn mới.
- Đơn được tạo trước, vé trừ sau, trong cùng một transaction; thiếu vé ở bất kỳ hạng nào thì không còn lại gì (không đơn, không hạng vé nào bị trừ).

`POST /api/orders/:id/cancel` chỉ huỷ được đơn `PENDING`; trạng thái khác trả `409 INVALID_STATE`. Đơn của người khác trả `404`.

Việc quét đơn hết hạn do một tác vụ nền trong server chạy 30 giây một lần.

### 6.3. Thanh toán VNPay

1. `POST /api/orders/:id/pay` trả về URL thanh toán. `vnp_Amount` = tổng tiền × 100, `vnp_TxnRef` = mã đơn, `vnp_ExpireDate` = `expires_at` của đơn để VNPay tự từ chối khi đã hết thời gian giữ.
2. VNPay báo kết quả qua hai đường: chuyển hướng trình duyệt về Return URL và gọi IPN từ server VNPay. Cả hai đường gọi chung một hàm xác nhận.
3. Hàm xác nhận kiểm tra chữ ký, kiểm tra số tiền khớp với đơn, rồi trong một transaction:
   - Đơn `PENDING` và thanh toán thành công: chuyển `PAID`, ghi `payments`, phát hành một dòng `tickets` cho mỗi vé.
   - Đơn `PENDING` và thanh toán thất bại: chuyển `CANCELLED`, trả vé về kho.
   - Đơn đã `PAID` (hoặc lần báo này đã được xử lý trước đó): không làm gì. IPN trả `RspCode` `02` ("Order already confirmed") theo quy định của VNPay; với cả `00` lẫn `02`, VNPay đều thôi gọi lại (xử lý lặp an toàn).
   - Đơn `EXPIRED` hoặc `CANCELLED` (người mua tự huỷ rồi vẫn trả tiền, ví dụ ở tab khác) nhưng tiền đã trừ: thử giữ lại vé; được thì `PAID`, không được thì `LATE_PAYMENT` và ghi log để xử lý tay. Không hoàn tiền tự động.
4. Frontend không tin tham số trên Return URL; trang kết quả luôn gọi lại `GET /api/orders/:id` để lấy trạng thái thật.

IPN cần một URL công khai. Khi chạy trên máy nhóm, luồng Return URL là đủ cho buổi demo; muốn thử IPN thì mở tunnel (ngrok hoặc tương đương).

### 6.4. Vé QR và check-in

- Mã QR chỉ chứa `tickets.code`. Mã là chuỗi ngẫu nhiên nên không đoán được.
- Check-in là một câu lệnh nguyên tử: `UPDATE tickets SET checked_in_at = now(), checked_in_by = :userId WHERE code = :code AND event_id = :eventId AND checked_in_at IS NULL`.
- Kết quả trả về một trong bốn trạng thái: hợp lệ, đã check-in trước đó (kèm thời điểm), vé không thuộc sự kiện này, mã không tồn tại.

### 6.5. Số vé còn lại theo thời gian thực

- Trang chi tiết sự kiện tham gia phòng Socket.IO `event:{id}`.
- Mỗi lần `available` thay đổi, server phát sự kiện `availability` với `{ ticketTypeId, available }`.
- Khi mới kết nối hoặc kết nối lại, client lấy số liệu qua REST rồi mới nghe cập nhật.
- Đồng hồ đếm ngược 10 phút chạy ở client dựa trên `expires_at` từ server.

## 7. REST API

Tiền tố `/api`. Dữ liệu JSON. Lỗi có dạng `{ "error": { "code": "SOLD_OUT", "message": "..." } }`.

| Phương thức và đường dẫn | Vai trò | Mô tả |
|---|---|---|
| `POST /auth/register` | Khách | Đăng ký người mua hoặc nhà tổ chức |
| `POST /auth/login` | Khách | Đăng nhập, đặt cookie |
| `POST /auth/logout` | Khách | Xoá cookie; không cần đăng nhập để đăng xuất khi phiên đã hết hạn vẫn thành công |
| `GET /auth/me` | Đã đăng nhập | Thông tin tài khoản hiện tại |
| `GET /events` | Khách | Sự kiện đã duyệt và chưa kết thúc, sớm nhất trước. Lọc `q` (tên hoặc địa điểm), `from`, `to` (theo thời gian bắt đầu); phân trang bằng `page`, `pageSize` (mặc định 12, tối đa 50). Trả `{ events, total, page, pageSize }` |
| `GET /events/:id` | Khách | Chi tiết sự kiện đã duyệt kèm hạng vé, số còn lại và tình trạng bán (`saleState`); sự kiện chưa duyệt trả `404` |
| `GET /organizer/events` | Nhà tổ chức | Sự kiện của tôi, mọi trạng thái |
| `POST /organizer/events` | Nhà tổ chức | Tạo sự kiện nháp |
| `GET /organizer/events/:id` | Nhà tổ chức | Chi tiết một sự kiện của tôi |
| `PATCH /organizer/events/:id` | Nhà tổ chức | Sửa sự kiện; trường được sửa tuỳ trạng thái (xem mục 6.1) |
| `POST /organizer/events/:id/banner` | Nhà tổ chức | Tải ảnh bìa: form multipart, trường `banner`, JPG/PNG/WebP, tối đa 2MB |
| `POST /organizer/events/:id/submit` | Nhà tổ chức | Gửi duyệt |
| `POST /organizer/events/:id/ticket-types` | Nhà tổ chức | Thêm hạng vé |
| `PATCH /organizer/ticket-types/:id` | Nhà tổ chức | Sửa hạng vé; trường được sửa tuỳ trạng thái sự kiện (xem mục 6.1) |
| `DELETE /organizer/ticket-types/:id` | Nhà tổ chức | Xoá hạng vé (chỉ khi sự kiện là bản nháp hoặc bị từ chối) |
| `GET /organizer/events/:id/orders` | Nhà tổ chức | Đơn của sự kiện |
| `GET /organizer/events/:id/stats` | Nhà tổ chức | Vé đã bán, doanh thu, số đã check-in theo từng hạng vé |
| `POST /organizer/events/:id/check-in` | Nhà tổ chức | Check-in theo mã vé |
| `GET /admin/events` | Admin | Lọc bằng `?status=`, mặc định chờ duyệt; trả kèm nhà tổ chức và hạng vé |
| `POST /admin/events/:id/approve` | Admin | Duyệt |
| `POST /admin/events/:id/reject` | Admin | Từ chối kèm lý do |
| `POST /orders` | Người mua | Tạo đơn và giữ vé |
| `GET /orders` | Người mua | Đơn của tôi |
| `GET /orders/:id` | Người mua | Chi tiết đơn |
| `POST /orders/:id/cancel` | Người mua | Huỷ đơn đang giữ chỗ (chưa thanh toán) |
| `POST /orders/:id/pay` | Người mua | Lấy URL thanh toán VNPay |
| `GET /payments/vnpay/return` | Khách | VNPay chuyển hướng về; xác nhận rồi chuyển sang trang kết quả |
| `GET /payments/vnpay/ipn` | VNPay | Xác nhận từ server VNPay |
| `GET /tickets` | Người mua | Vé của tôi |

Lỗi `422 VALIDATION_ERROR` kèm thêm `details`: một mảng `{ "field": "email", "message": "..." }` để giao diện báo lỗi tại từng ô nhập.

Mã lỗi chính: `401 UNAUTHENTICATED`, `401 INVALID_CREDENTIALS`, `409 EMAIL_TAKEN`, `403 FORBIDDEN`, `404 NOT_FOUND`, `409 SOLD_OUT`, `409 HOLD_EXISTS`, `409 INVALID_STATE`, `410 ORDER_EXPIRED`, `422 VALIDATION_ERROR`.

## 8. Lệnh

```
Chạy cả hệ thống:   docker compose up --build
Dừng:               docker compose down
Backend (dev):      cd server && npm run dev
Frontend (dev):     cd client && npm run dev
Migration:          cd server && npx prisma migrate dev
Seed dữ liệu demo:  cd server && npm run seed
Seed trong Docker:  docker compose exec server npm run seed
Kiểm thử backend:   cd server && npm test      (cần `docker compose up -d db` trước)
Kiểm thử frontend:  cd client && npm test
Lint:               npm run lint               (chạy trong server/ hoặc client/)
```

Kiểm thử backend chạy trên cơ sở dữ liệu riêng `ticket_test`, tự tạo và tự áp dụng migration, nên không đụng dữ liệu dev.

## 9. Cấu trúc thư mục

```
client/                 → Ứng dụng React
  src/pages/            → Mỗi màn hình một file
  src/components/       → Thành phần dùng chung
  src/api/              → Hàm gọi REST API và socket
server/                 → API Express
  prisma/               → schema.prisma, migrations, seed.js
  src/modules/<module>/ → routes, controller, service của từng module ở mục 3
  src/middleware/       → xác thực, phân quyền, xử lý lỗi
  src/jobs/             → tác vụ quét đơn hết hạn
  tests/                → kiểm thử tích hợp
  uploads/              → ảnh bìa (không commit)
docs/intent/            → bản ý định đã xác nhận
docker-compose.yml
.env.example            → mẫu biến môi trường, không chứa giá trị thật
SPEC.md
```

## 10. Phong cách mã

- Tên biến và hàm `camelCase`; tên bảng và cột `snake_case`; tên file `kebab-case`.
- Route chỉ khai báo đường dẫn và middleware; controller đọc và kiểm tra đầu vào; nghiệp vụ nằm trong service.
- Mọi thay đổi `available` đi qua service của module `orders`, không nơi nào khác được sửa cột này.
- Lỗi nghiệp vụ ném `AppError(status, code, message)`; một middleware duy nhất đổi lỗi thành JSON.

```js
// server/src/modules/orders/order.service.js
export async function createHold({ userId, eventId, items }) {
  const sorted = [...items].sort((a, b) => a.ticketTypeId - b.ticketTypeId);

  return prisma.$transaction(async (tx) => {
    for (const { ticketTypeId, quantity } of sorted) {
      const updated = await tx.$executeRaw`
        UPDATE ticket_types
           SET available = available - ${quantity}
         WHERE id = ${ticketTypeId}
           AND event_id = ${eventId}
           AND available >= ${quantity}`;
      if (updated === 0) {
        throw new AppError(409, 'SOLD_OUT', 'Hạng vé này không còn đủ số lượng.');
      }
    }
    return createPendingOrder(tx, { userId, eventId, items: sorted });
  });
}
```

## 11. Chiến lược kiểm thử

| Mức | Công cụ | Phạm vi |
|---|---|---|
| Tích hợp API | Vitest + Supertest, PostgreSQL thật trong Docker | Mọi endpoint: trường hợp thành công, sai vai trò, sai trạng thái |
| Đồng thời | Vitest | 50 yêu cầu song song tranh 10 vé: đúng 10 thành công, `available` về 0, không âm |
| Đơn vị | Vitest | Tạo và kiểm tra chữ ký VNPay, tính tổng tiền, chuyển trạng thái đơn |
| Giao diện | Thủ công theo kịch bản demo | Luồng khép kín ở mục 13 |

Không đặt ngưỡng độ phủ. Bắt buộc có kiểm thử cho: chống bán vượt, hết hạn giữ chỗ, xử lý lặp kết quả thanh toán, check-in hai lần, và phân quyền trên mọi route của nhà tổ chức và admin.

## 12. Ranh giới

**Luôn làm**
- Kiểm tra đầu vào bằng `zod` ở mọi endpoint.
- Kiểm tra quyền sở hữu: nhà tổ chức chỉ chạm được sự kiện của mình, người mua chỉ xem được đơn và vé của mình.
- Kiểm tra chữ ký và số tiền trên mọi phản hồi từ VNPay trước khi đổi trạng thái đơn.
- Chạy kiểm thử trước khi gộp nhánh.

**Hỏi cả nhóm trước**
- Đổi schema cơ sở dữ liệu sau khi đã có migration đầu tiên.
- Thêm thư viện mới.
- Đổi hợp đồng API ở mục 7.

**Không bao giờ**
- Commit file `.env`, khoá bí mật VNPay hoặc khoá JWT.
- Sửa `available` ngoài service của module `orders`.
- Tin trạng thái thanh toán do frontend gửi lên.
- Xoá hoặc bỏ qua kiểm thử đang hỏng để cho qua.

## 13. Tiêu chí thành công

1. `docker compose up --build` trên một máy sạch dựng được cả hệ thống, và `npm run seed` tạo tài khoản admin cùng dữ liệu mẫu.
2. Nhà tổ chức đăng ký, tạo sự kiện với ít nhất hai hạng vé và gửi duyệt.
3. Sự kiện chưa duyệt không hiện ở danh sách công khai; sau khi admin duyệt thì hiện.
4. Người mua đặt vé, thanh toán qua sandbox VNPay và thấy đơn chuyển `PAID` mà không cần tải lại trang thủ công.
5. Trang "Vé của tôi" hiện một mã QR cho mỗi vé đã mua.
6. Nhà tổ chức quét QR: lần đầu báo hợp lệ, lần hai báo đã check-in kèm thời điểm.
7. Trang thống kê của nhà tổ chức hiện đúng số vé đã bán, doanh thu và số đã check-in.
8. Hai trình duyệt cùng đặt vé cuối cùng: đúng một bên giữ được, bên kia nhận thông báo hết vé.
9. Số vé còn lại trên trình duyệt thứ hai đổi trong vòng 2 giây sau khi trình duyệt thứ nhất giữ vé, không cần tải lại.
10. Đơn không thanh toán tự chuyển `EXPIRED` trong vòng 10 phút 30 giây và vé trở về kho.
11. Gọi API của nhà tổ chức hoặc admin bằng tài khoản sai vai trò trả `403`; chạm sự kiện của nhà tổ chức khác trả `403` hoặc `404`.
12. Toàn bộ kiểm thử ở mục 11 chạy qua.
13. Bản demo online truy cập được qua HTTPS từ mạng ngoài và điện thoại; tài khoản dùng thử của cả ba vai trò đăng nhập được; luồng đặt vé → thanh toán → vé QR → check-in chạy được trên bản demo.
14. Báo cáo viết theo template của môn.

## 14. Ngoài phạm vi (để lại cho V2)

- Sơ đồ chọn ghế: cần trình soạn sơ đồ cho từng địa điểm, quá tốn công.
- Hoàn vé, đổi vé, huỷ vé sau khi đã thanh toán: ghi vào "hướng phát triển" trong báo cáo.
- Thanh toán tiền thật và các cổng khác ngoài VNPay.
- Vé miễn phí và mã giảm giá.
- Gửi vé và thông báo qua email.
- Quên mật khẩu, đăng nhập bằng mạng xã hội.
- Tài khoản nhân viên check-in riêng cho nhà tổ chức.
- Admin khoá tài khoản, quản lý người dùng.
- Huỷ sự kiện đã duyệt.
- Ứng dụng di động.

## 15. Quyết định đã chốt và việc cần làm trước

Đã chốt ngày 2026-12-02: JavaScript, Prisma, Ant Design, mã nguồn để trên GitHub.

Việc cần làm trước khi bắt đầu module `payments`:

1. **Đăng ký tài khoản merchant sandbox VNPay** để lấy `vnp_TmnCode` và `vnp_HashSecret`. Nhóm chưa có tài khoản này. Nên đăng ký ngay trong tuần đầu vì đây là phụ thuộc bên ngoài duy nhất của dự án.
2. **Đối chiếu tài liệu sandbox chính thức của VNPay.** Tên tham số, cách ký và số tiền tối thiểu trong spec này viết theo hiểu biết chung, chưa kiểm chứng.

Không còn câu hỏi mở nào.
