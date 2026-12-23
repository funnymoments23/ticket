# Kịch bản demo

Kịch bản khoảng 12–15 phút, đi qua cả ba vai trò. Làm theo thứ tự từ trên xuống. Mỗi bước ghi rõ cần thấy gì để biết đã đúng.

## 0. Chuẩn bị (2 phút)

1. Từ thư mục gốc của kho, chạy ba lệnh (chi tiết ở [README](../README.md)):

   ```bash
   cp .env.example .env
   docker compose up --build -d --wait
   docker compose exec server npm run seed
   ```

   Lệnh cuối in ra danh sách tài khoản và số sự kiện mới tạo. Chờ tới khi lệnh chạy xong.

2. Mở **http://localhost:8080** trên bốn cửa sổ trình duyệt tách biệt (dùng các hồ sơ/ẩn danh khác nhau để cookie không dùng chung):

   | Cửa sổ | Vai trò | Tài khoản | Mật khẩu |
   |---|---|---|---|
   | A | Người mua | `buyer@ticket.local` | `demo123456` |
   | B | Người mua | `buyer2@ticket.local` | `demo123456` |
   | C | Nhà tổ chức | `organizer@ticket.local` | `demo123456` |
   | D | Quản trị viên | `admin@ticket.local` | `admin123456` (hoặc theo `.env`) |

3. Nếu đây là lần chạy lại và dữ liệu cũ đã bị thay đổi nhiều, reset trước khi bắt đầu:

   ```bash
   docker compose down -v
   docker compose up --build -d --wait
   docker compose exec server npm run seed
   ```

> Chưa cấu hình VNPay sandbox thì bỏ qua bước 6; vé Thường đã seed sẵn trong tài khoản A vẫn đủ cho bước 7–8.

## 1. Khách xem sự kiện công khai (1 phút)

Chưa đăng nhập ở cửa sổ A.

1. Vào trang chủ. Thấy đúng hai sự kiện đã duyệt sắp diễn ra: **Đêm nhạc mùa đông 2026** và **Workshop nhiếp ảnh sinh viên**. Các sự kiện nháp, chờ duyệt, bị từ chối không xuất hiện.
2. Gõ `mùa đông` vào ô tìm kiếm. Danh sách còn **Đêm nhạc mùa đông 2026**. Xoá ô tìm kiếm để thấy lại cả hai.
3. Mở **Workshop nhiếp ảnh sinh viên**. Hạng vé **Tham dự** ghi **Mở bán lúc ...** (chưa tới giờ mở bán), không có nút giữ vé.
4. Quay lại trang chủ, mở **Đêm nhạc mùa đông 2026**. Hạng **VIP** ghi **Chỉ còn 1 vé**, hạng **Thường** ghi **Còn 39 vé** (đã có 1 vé Thường bán sẵn cho tài khoản A). Khách chưa đăng nhập thấy nút **Đăng nhập để đặt vé**.

## 2. Nhà tổ chức sửa sự kiện bị từ chối và gửi duyệt lại (2 phút)

Cửa sổ C:

1. Đăng nhập `organizer@ticket.local`. Thanh điều hướng có **Sự kiện của tôi**.
2. Danh sách có 5 sự kiện kèm nhãn trạng thái: **Bản nháp**, **Chờ duyệt**, **Đã duyệt** (2 sự kiện), **Bị từ chối**.
3. Mở **Đêm hài độc thoại mở màn** (đang **Bị từ chối**). Thấy lý do: *Mô tả chưa nêu rõ nội dung chương trình và thành phần tham gia. Hãy bổ sung rồi gửi duyệt lại.*
4. Sửa ô mô tả, thêm câu *Chương trình gồm 5 tiết mục độc thoại của các sinh viên, có phần giao lưu với khán giả.* (tuỳ chọn: bấm **Tải ảnh bìa lên** và chọn một ảnh JPG/PNG/WebP dưới 2 MB).
5. Bấm **Lưu thay đổi**. Sau đó bấm **Gửi duyệt lại**, xác nhận **Gửi duyệt**. Nhãn chuyển thành **Chờ duyệt**, form không sửa được nữa.

Cửa sổ D (admin) có thể làm luôn bước 3, hoặc để dành sau bước 8.

## 3. Admin duyệt và từ chối (2 phút)

Cửa sổ D:

1. Đăng nhập `admin@ticket.local`. Vào **Duyệt sự kiện**. Mặc định đang ở tab **Chờ duyệt**, thấy 2 sự kiện: **Cuộc thi tranh biện liên trường** và **Đêm hài độc thoại mở màn**.
2. Ở **Cuộc thi tranh biện liên trường**, bấm **Xem và duyệt**. Kiểm tra tên, địa điểm, thời gian, hạng vé **Khán giả** giá 60.000đ, số lượng 120. Bấm **Duyệt**, xác nhận **Duyệt sự kiện này?**. Sự kiện biến khỏi tab **Chờ duyệt**.
3. Ở **Đêm hài độc thoại mở màn**, bấm **Xem và duyệt**, rồi bấm **Từ chối**. Nhập lý do *Ảnh bìa và mô tả cần chỉnh lại cho rõ chương trình.* vào ô **Lý do từ chối**, bấm **Từ chối sự kiện**.
4. Tải lại trang chủ ở cửa sổ A: **Cuộc thi tranh biện liên trường** đã xuất hiện công khai; **Đêm hài độc thoại mở màn** vẫn không hiện.
5. Cửa sổ C tải lại **Sự kiện của tôi**: **Đêm hài độc thoại mở màn** trở về **Bị từ chối** với lý do mới. Sửa mô tả thêm một câu rồi **Lưu thay đổi** → **Gửi duyệt lại**. Cửa sổ D tải lại tab **Chờ duyệt**, mở sự kiện này và bấm **Duyệt**. Có thể bỏ qua vòng từ chối thứ hai nếu đang thiếu thời gian.

## 4. Hai trình duyệt tranh vé cuối (2 phút) — điểm nhấn

Cửa sổ A và B (đăng nhập lần lượt bằng tài khoản người mua):

1. Cả hai mở **Đêm nhạc mùa đông 2026**. Cả hai đang thấy **VIP — Chỉ còn 1 vé**, **Thường — Còn 39 vé**.
2. Cả hai chọn số lượng **VIP = 1** nhưng **chưa bấm**.
3. Bấm **Giữ vé** ở cửa sổ A. A được đưa sang trang đơn: trạng thái **Đang giữ chỗ**, đồng hồ **Thời gian còn lại: 09:...**, tổng tiền 500.000đ.
4. Trong vòng khoảng 2 giây, cửa sổ B **không cần tải lại** cập nhật hạng VIP thành **Hết vé** và không cho chọn nữa. Nếu B bấm **Giữ vé** gần như cùng lúc với A thì B thấy thông báo **Không còn đủ vé** và số vé được tải lại về 0. Chỉ đúng một yêu cầu giữ được vé.
5. Cửa sổ A bấm **Huỷ đơn**, xác nhận **Huỷ đơn**. A thấy thông báo **Đơn đã bị huỷ**; trong vòng 2 giây cửa sổ B thấy VIP trở lại **Chỉ còn 1 vé**.
6. (Tuỳ chọn) A đặt lại VIP 1 vé rồi để yên khoảng 10 phút: khi hết **Thời gian còn lại**, đơn tự chuyển **Hết hạn**, vé về kho và B thấy lại **Chỉ còn 1 vé**. Không cần chờ bước này trong buổi demo chính.

## 5. Nhà tổ chức tạo sự kiện nháp (tuỳ chọn, 1 phút)

Cửa sổ C, chỉ làm nếu còn thời gian:

1. **Sự kiện của tôi** → **Tạo sự kiện**. Nhập tên, địa điểm, thời gian bắt đầu/kết thúc trong tương lai, mô tả, tải ảnh bìa.
2. Thêm một hạng vé (ví dụ **Thường**, giá 100.000đ, số lượng 50) trong phần hạng vé.
3. Bấm **Tạo sự kiện nháp**. Sự kiện xuất hiện với nhãn **Bản nháp**. Mở sự kiện, bấm **Gửi duyệt** để nó vào hàng chờ của admin.

## 6. Thanh toán VNPay (tuỳ chọn, 2 phút)

Chỉ làm khi `.env` đã có `VNP_TMN_CODE` và `VNP_HASH_SECRET`.

1. Cửa sổ B mở **Đêm nhạc mùa đông 2026**, chọn **Thường = 1**, bấm **Giữ vé**.
2. Trên trang đơn, bấm **Thanh toán qua VNPay**. Trình duyệt sang trang thanh toán sandbox VNPay.
3. Nhập thẻ thử theo tài liệu merchant sandbox trong email đăng ký, hoàn tất thanh toán.
4. VNPay chuyển về trang đơn. Trang tự tải lại trạng thái mới nhất (không tin tham số trên URL): đơn hiện **Đã thanh toán** kèm thông báo **Thanh toán thành công**.
5. Nếu bấm huỷ ở trang VNPay: quay về trang đơn, đơn hiện **Đã huỷ** và vé không bị giữ nữa.

## 7. Vé QR, check-in và thống kê (2 phút)

Dùng vé Thường đã seed sẵn của cửa sổ A để demo kể cả khi không cấu hình VNPay. Nếu vừa thanh toán ở bước 6, tài khoản B cũng có vé mới.

1. Cửa sổ A vào **Vé của tôi**. Thấy vé **Đêm nhạc mùa đông 2026**, hạng **Thường**, kèm mã QR và dòng **Mã vé: ...** (32 ký tự).
2. Cửa sổ C vào **Sự kiện của tôi** → **Đêm nhạc mùa đông 2026** → **Tổng quan**. Trên dữ liệu mới seed: **Vé đã bán** 1, **Doanh thu** 250.000đ, **Đã check-in** 0; bảng đơn có đơn `DEMOORDER001`, người mua Nguyễn Văn An, hạng Thường, số lượng 1, trạng thái **Đã thanh toán**.
3. Bấm **Check-in** ở góc phải. Trong thẻ **Nhập mã vé bằng tay**, dán mã vé vừa chép từ cửa sổ A rồi bấm **Check-in**. Kết quả: **Hợp lệ — đã check-in** kèm hạng vé và thời điểm.
4. Bấm **Check-in** lại đúng mã đó. Kết quả: **Vé đã được check-in trước đó** kèm thời điểm lần đầu. Thử nhập `khong-ton-tai`: báo **Mã vé không tồn tại**.
5. (Tuỳ chọn) Bấm **Bật camera** để quét QR của cửa sổ A. Camera cần trang chạy trên `localhost` hoặc HTTPS và quyền truy cập camera của trình duyệt; không dùng được thì luôn có ô nhập mã tay.
6. Cửa sổ A tải lại **Vé của tôi**: vé có thêm dòng **Đã check-in lúc ...**. Cửa sổ C tải lại **Tổng quan**: **Đã check-in** tăng lên 1.

## 8. Kiểm tra phân quyền nhanh (30 giây, tuỳ chọn)

- Ở cửa sổ A (người mua), mở thẳng đường dẫn `/nha-to-chuc/su-kien` hoặc `/quan-tri/duyet-su-kien`: thấy trang **Không có quyền truy cập**.
- Chưa đăng nhập, mở trang đơn của người khác hoặc trang cần đăng nhập: bị đưa về trang đăng nhập.
- Bộ kiểm thử tự động cho toàn bộ route organizer/admin/order nằm ở `server/tests/authorization.test.js`; chạy bằng `cd server && npm test -- authorization`.

## Ghi chú khi có sự cố

- **Cổng bị chiếm khi chạy `docker compose up`**: đổi `WEB_PORT`, `API_PORT` hoặc `DB_PORT` trong `.env` rồi chạy lại; địa chỉ web theo `WEB_PORT` (mặc định 8080).
- **Nút thanh toán báo lỗi cấu hình**: chưa điền VNPay trong `.env`; bỏ bước 6.
- **Muốn làm lại từ đầu**: chạy nhóm lệnh reset ở mục 0 (xoá sạch dữ liệu và ảnh tải lên), rồi đăng nhập lại.
- **Dữ liệu mẫu xuất hiện ở mọi lần khởi động container**: seed là idempotent, không tạo trùng tài khoản, sự kiện hay vé đã seed.
