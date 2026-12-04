# Danh sách việc: Nền tảng đặt vé sự kiện — V1

Kế hoạch: [plan.md](plan.md). Spec: [SPEC.md](../SPEC.md).

Làm tuần tự từ trên xuống. Cỡ việc: S = 1–2 file, M = 3–5 file. Mọi việc có mã đều phải qua `npm run lint` và `npm test` ở thư mục liên quan trước khi gộp.

---

## Tuần 1 (02–08/12): Nền tảng và sự kiện

### - [x] T1: Khởi tạo khung dự án — M
Kho git, `client/` (Vite, React, Ant Design), `server/` (Express), Docker Compose với PostgreSQL, oxlint, `.env.example`, lớp `AppError` và middleware xử lý lỗi. Prisma được cài ở T2 cùng với schema.
- **Đạt khi:** `docker compose up --build` dựng được ba dịch vụ; `GET /api/health` trả `200`; trang React mặc định mở được.
- **Kiểm tra:** chạy lệnh trên từ thư mục vừa clone.
- **Phụ thuộc:** không.
- **File:** `docker-compose.yml`, `server/src/app.js`, `server/src/middleware/error.js`, `client/src/main.jsx`, `.env.example`

### - [x] T2: Schema cơ sở dữ liệu và seed admin — M
Toàn bộ bảy bảng ở mục 5 của spec, kèm ràng buộc `CHECK` trên `available` và chỉ mục unique một phần cho đơn `PENDING`. Seed tạo tài khoản admin.
- **Đạt khi:** `npx prisma migrate dev` chạy sạch; `npm run seed` tạo admin; chèn `available = -1` bị cơ sở dữ liệu từ chối.
- **Kiểm tra:** `cd server && npm test` (kiểm thử ràng buộc).
- **Phụ thuộc:** T1.
- **File:** `server/prisma/schema.prisma`, `server/prisma/migrations/`, `server/prisma/seed.js`

### - [ ] T3: Đăng ký VNPay sandbox và đối chiếu tài liệu — S
Một thành viên khác đăng ký merchant sandbox ngay ngày 02/12. Người viết mã đọc tài liệu chính thức và sửa mục 6.3 của spec nếu tên tham số, cách ký hoặc số tiền tối thiểu khác.
- **Đạt khi:** có `vnp_TmnCode` và `vnp_HashSecret` trong `.env` cục bộ (không commit); spec đã khớp tài liệu.
- **Kiểm tra:** đọc lại mục 6.3 đối chiếu với tài liệu.
- **Phụ thuộc:** không. Phải xong trước T13.
- **File:** `SPEC.md`, `.env.example`

### - [x] T4: Đăng ký, đăng nhập, phân quyền — M
Bốn endpoint `/auth/*`, cookie JWT `httpOnly`, middleware `requireAuth` và `requireRole`.
- **Đạt khi:** đăng ký được người mua và nhà tổ chức; không tự đăng ký được admin; sai mật khẩu trả `401`; route cần vai trò trả `403` khi sai vai trò.
- **Kiểm tra:** `cd server && npm test -- auth`
- **Phụ thuộc:** T2.
- **File:** `server/src/modules/identity/*`, `server/src/middleware/auth.js`, `server/tests/auth.test.js`

### - [x] T5: Khung giao diện và màn hình đăng nhập — M
Bố cục Ant Design, định tuyến, chặn trang theo vai trò, hàm gọi API dùng chung, form đăng ký và đăng nhập.
- **Đạt khi:** mỗi vai trò đăng nhập xong thấy đúng thanh điều hướng của mình; chưa đăng nhập mà vào trang cần quyền thì bị đưa về trang đăng nhập; đã đăng nhập nhưng sai vai trò thì thấy trang "Không có quyền truy cập".
- **Kiểm tra:** thủ công với ba tài khoản.
- **Phụ thuộc:** T4.
- **File:** `client/src/App.jsx`, `client/src/api/client.js`, `client/src/pages/Login.jsx`, `client/src/pages/Register.jsx`, `client/src/components/AppLayout.jsx`

### - [x] T6: Nhà tổ chức tạo và sửa sự kiện nháp — M
`GET/POST/PATCH /organizer/events`, tải ảnh bìa, màn hình danh sách và form sự kiện.
- **Đạt khi:** tạo, sửa, xem lại được sự kiện nháp có ảnh bìa; nhà tổ chức khác không xem hay sửa được.
- **Kiểm tra:** `cd server && npm test -- events`
- **Phụ thuộc:** T5.
- **File:** `server/src/modules/events/*`, `client/src/pages/organizer/EventList.jsx`, `client/src/pages/organizer/EventForm.jsx`, `server/tests/events.test.js`

### - [x] T7: Quản lý hạng vé — M
Ba endpoint hạng vé và phần hạng vé trong form sự kiện. Áp dụng giả định 8 của spec cho sự kiện đã duyệt.
- **Đạt khi:** thêm, sửa, xoá hạng vé trên sự kiện nháp; trên sự kiện đã duyệt thì đổi giá hoặc giảm số lượng trả `409 INVALID_STATE`.
- **Kiểm tra:** `cd server && npm test -- ticket-types`
- **Phụ thuộc:** T6.
- **File:** `server/src/modules/events/ticket-type.*`, `client/src/pages/organizer/TicketTypeEditor.jsx`, `server/tests/ticket-types.test.js`

### - [x] T8: Gửi duyệt và admin duyệt sự kiện — M
`POST .../submit`, ba endpoint `/admin/events*`, màn hình duyệt của admin.
- **Đạt khi:** gửi duyệt thiếu hạng vé bị từ chối; admin duyệt hoặc từ chối kèm lý do; sự kiện bị từ chối sửa và gửi lại được.
- **Kiểm tra:** `cd server && npm test -- review`
- **Phụ thuộc:** T7.
- **File:** `server/src/modules/events/review.*`, `client/src/pages/admin/ReviewQueue.jsx`, `server/tests/review.test.js`

### - [x] T9: Trang danh sách và chi tiết sự kiện công khai — M
`GET /events`, `GET /events/:id`, trang chủ có tìm kiếm và lọc ngày, trang chi tiết.
- **Đạt khi:** chỉ sự kiện đã duyệt xuất hiện; tìm theo tên và lọc theo ngày hoạt động; trang chi tiết hiện hạng vé, giá và số còn lại.
- **Kiểm tra:** `cd server && npm test -- public-events`
- **Phụ thuộc:** T8.
- **File:** `server/src/modules/events/public.*`, `client/src/pages/Home.jsx`, `client/src/pages/EventDetail.jsx`, `server/tests/public-events.test.js`

### Mốc sự kiện (08/12)
- [ ] `docker compose up --build` chạy từ thư mục vừa clone
- [ ] Nhà tổ chức tạo sự kiện, admin duyệt, khách thấy sự kiện trên trang chủ (đã chạy qua API ngày 02/12; còn phải bấm thử trên trình duyệt)
- [ ] Đã nộp đơn đăng ký VNPay sandbox
- [x] Toàn bộ kiểm thử chạy qua (172 ca server, 68 ca client, ngày 02/12)

---

## Tuần 2 (09–15/12): Đặt vé và thanh toán

### - [x] T10: Giữ vé chống bán vượt — M
`POST /orders` theo mục 6.2 của spec và `POST /orders/:id/cancel`. Đây là việc rủi ro nhất của dự án.
- **Đạt khi:** 50 yêu cầu song song tranh 10 vé cho đúng 10 đơn thành công và `available = 0`; đơn thứ hai của cùng người cho cùng sự kiện trả `409 HOLD_EXISTS`; huỷ đơn trả vé về kho đúng một lần.
- **Kiểm tra:** `cd server && npm test -- orders`
- **Phụ thuộc:** T9.
- **File:** `server/src/modules/orders/order.service.js`, `order.routes.js`, `order.controller.js`, `server/tests/orders.concurrency.test.js`

### - [x] T11: Đơn giữ chỗ tự hết hạn — S
Tác vụ nền 30 giây một lần chuyển đơn `PENDING` quá hạn sang `EXPIRED` và trả vé.
- **Đạt khi:** đơn quá hạn chuyển `EXPIRED` và `available` tăng lại đúng số lượng; chạy tác vụ hai lần liên tiếp không trả vé hai lần.
- **Kiểm tra:** `cd server && npm test -- expire`
- **Phụ thuộc:** T10.
- **File:** `server/src/jobs/expire-orders.js`, `server/tests/expire.test.js`

### - [x] T12: Giao diện đặt vé và đơn của tôi — M
Chọn số lượng theo hạng vé, trang đơn có đồng hồ đếm ngược, nút huỷ, danh sách đơn của tôi.
- **Đạt khi:** đặt được vé từ trang chi tiết; đồng hồ đếm đúng theo `expires_at`; hết vé thì hiện thông báo rõ ràng thay vì lỗi chung.
- **Kiểm tra:** thủ công.
- **Phụ thuộc:** T11.
- **File:** `client/src/pages/OrderDetail.jsx`, `client/src/pages/MyOrders.jsx`, `client/src/components/TicketPicker.jsx`, `client/src/api/orders.js`

### - [x] T13: Tạo URL thanh toán VNPay — S
Hàm dựng URL và hàm ký, kiểm tra chữ ký; `POST /orders/:id/pay`.
- **Đạt khi:** URL sinh ra mở được trang thanh toán sandbox; kiểm thử đơn vị cho ký và kiểm tra chữ ký chạy qua; đơn hết hạn trả `410 ORDER_EXPIRED`.
- **Kiểm tra:** `cd server && npm test -- vnpay`
- **Phụ thuộc:** T3, T10.
- **File:** `server/src/modules/payments/vnpay.js`, `payment.routes.js`, `server/tests/vnpay.test.js`

### - [x] T14: Xác nhận thanh toán và phát hành vé — M
Hàm xác nhận chung cho Return URL và IPN theo mục 6.3, gồm cả bốn nhánh trạng thái đơn.
- **Đạt khi:** thanh toán thành công chuyển đơn `PAID` và tạo đúng số dòng `tickets`; gọi lặp không tạo thêm vé; sai chữ ký hoặc sai số tiền không đổi trạng thái; thanh toán thất bại trả vé về kho.
- **Kiểm tra:** `cd server && npm test -- payment-confirm`
- **Phụ thuộc:** T13.
- **File:** `server/src/modules/payments/confirm.service.js`, `payment.controller.js`, `server/tests/payment-confirm.test.js`

### - [x] T15: Nút thanh toán và trang kết quả — S
Nút thanh toán trên trang đơn; trang kết quả gọi lại `GET /orders/:id` thay vì tin tham số trên URL.
- **Đạt khi:** trả tiền xong được đưa về trang kết quả và thấy đơn `PAID` mà không tải lại trang thủ công; huỷ giữa chừng thấy thông báo thất bại.
- **Kiểm tra:** thủ công với thẻ thử của sandbox.
- **Phụ thuộc:** T12, T14.
- **File:** `client/src/pages/OrderDetail.jsx`, `client/src/pages/PaymentResult.jsx`

### Mốc thanh toán (15/12)
- [x] Kiểm thử 50 yêu cầu tranh 10 vé chạy qua
- [x] Trả tiền qua sandbox xong thì đơn `PAID` và vé được phát hành (hoặc đã kích hoạt phương án cổng giả) (thử tay ngày 04/12: thanh toán thành công và huỷ trên VNPay đều đúng)
- [x] Đơn không thanh toán tự hết hạn và vé về kho
- [ ] Rà lại tiến độ, quyết định có cắt gì ở tuần 3 không

---

## Tuần 3 (16–22/12): Vé, check-in, cập nhật trực tiếp, hoàn thiện

### - [ ] T16: Vé của tôi kèm mã QR — S
`GET /tickets` và trang hiển thị mỗi vé một mã QR.
- **Đạt khi:** mỗi vé đã mua hiện một mã QR riêng kèm tên sự kiện và hạng vé; không thấy vé của người khác.
- **Kiểm tra:** `cd server && npm test -- tickets`
- **Phụ thuộc:** T14.
- **File:** `server/src/modules/tickets/ticket.*`, `client/src/pages/MyTickets.jsx`, `server/tests/tickets.test.js`

### - [ ] T17: Check-in bằng QR — M
`POST .../check-in` theo mục 6.4 và màn hình quét bằng camera, có ô nhập mã tay.
- **Đạt khi:** quét lần đầu báo hợp lệ; lần hai báo đã check-in kèm thời điểm; vé của sự kiện khác và mã không tồn tại báo đúng loại lỗi; hai yêu cầu check-in đồng thời chỉ một cái thành công.
- **Kiểm tra:** `cd server && npm test -- check-in`, rồi quét thử bằng webcam.
- **Phụ thuộc:** T16.
- **File:** `server/src/modules/tickets/check-in.*`, `client/src/pages/organizer/CheckIn.jsx`, `server/tests/check-in.test.js`

### - [ ] T18: Thống kê và danh sách đơn cho nhà tổ chức — M
`GET .../stats`, `GET .../orders`, trang tổng quan của sự kiện.
- **Đạt khi:** số vé đã bán, doanh thu và số đã check-in theo từng hạng vé khớp với dữ liệu trong cơ sở dữ liệu; chỉ tính đơn `PAID`.
- **Kiểm tra:** `cd server && npm test -- stats`
- **Phụ thuộc:** T17.
- **File:** `server/src/modules/tickets/stats.*`, `client/src/pages/organizer/EventDashboard.jsx`, `server/tests/stats.test.js`

### - [ ] T19: Đẩy số vé còn lại qua WebSocket — M
Máy chủ Socket.IO, phòng `event:{id}`, phát `availability` sau mỗi lần `available` đổi (giữ, huỷ, hết hạn, thanh toán thất bại).
- **Đạt khi:** client trong phòng nhận sự kiện sau khi một đơn được tạo, huỷ hoặc hết hạn; client ở phòng khác không nhận.
- **Kiểm tra:** `cd server && npm test -- realtime`
- **Phụ thuộc:** T11, T14.
- **File:** `server/src/modules/realtime/socket.js`, `server/src/modules/orders/order.service.js`, `server/tests/realtime.test.js`

### - [ ] T20: Trang chi tiết cập nhật số vé trực tiếp — S
Trang chi tiết tham gia phòng, cập nhật số còn lại, lấy lại số liệu qua REST khi kết nối lại.
- **Đạt khi:** mở hai trình duyệt, bên này giữ vé thì bên kia thấy số đổi trong vòng 2 giây.
- **Kiểm tra:** thủ công với hai trình duyệt.
- **Phụ thuộc:** T19.
- **File:** `client/src/api/socket.js`, `client/src/pages/EventDetail.jsx`

### - [ ] T21: Kiểm thử phân quyền toàn bộ route — S
Một bộ kiểm thử đi qua mọi route của nhà tổ chức và admin với sai vai trò và sai chủ sở hữu.
- **Đạt khi:** mọi route ở mục 7 của spec có ít nhất một ca sai vai trò trả `403` và một ca sai chủ sở hữu trả `403` hoặc `404`.
- **Kiểm tra:** `cd server && npm test -- authorization`
- **Phụ thuộc:** T18.
- **File:** `server/tests/authorization.test.js`

### - [ ] T22: Dữ liệu demo và kịch bản demo — S
Seed vài sự kiện ở nhiều trạng thái, các tài khoản mẫu, README hướng dẫn dựng, và một kịch bản demo viết thành từng bước.
- **Đạt khi:** từ thư mục vừa clone, chạy ba lệnh là có đủ dữ liệu để demo; kịch bản gồm cả màn hai trình duyệt tranh vé cuối.
- **Kiểm tra:** một thành viên khác làm theo kịch bản mà không cần hỏi.
- **Phụ thuộc:** T20.
- **File:** `server/prisma/seed.js`, `docs/demo-script.md`, `README.md`

### - [ ] T23: Sửa lỗi và rà giao diện — M
Sửa các lỗi thành viên khác ghi lại khi chạy thử; rà thông báo lỗi, trạng thái đang tải và trạng thái trống trên mọi màn hình.
- **Đạt khi:** không còn lỗi nào chặn kịch bản demo; mọi form báo lỗi bằng tiếng Việt dễ hiểu.
- **Kiểm tra:** chạy lại kịch bản demo hai lần liên tiếp không lỗi.
- **Phụ thuộc:** T22.

### Mốc hoàn thành (22/12)
- [ ] Tiêu chí thành công 1–12 trong spec đều đạt
- [ ] Toàn bộ kiểm thử chạy qua
- [ ] Chạy kịch bản demo hai lần từ thư mục vừa clone không lỗi

---

## Song song, do các thành viên khác làm

### - [ ] T24: Báo cáo và sơ đồ use case
Viết theo template của môn, có sơ đồ use case cho ba vai trò, sơ đồ cơ sở dữ liệu, mô tả luồng giữ vé và thanh toán, ảnh chụp màn hình. Mục "hướng phát triển" ghi các điểm ở mục 14 của spec. Không cần video demo.
- **Đạt khi:** đủ các mục của template; sơ đồ use case khớp bảng vai trò ở mục 1 của spec.
- **Kiểm tra:** người viết mã đọc phần kỹ thuật để xác nhận đúng với hệ thống thật.
- **Phụ thuộc:** sơ đồ use case và phần thiết kế viết được ngay từ spec; ảnh chụp màn hình chờ mốc 22/12.
