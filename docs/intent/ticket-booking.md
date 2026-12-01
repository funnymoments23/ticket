# Ý định dự án: Nền tảng đặt vé sự kiện

Trạng thái: đã xác nhận ngày 2026-12-02 (qua phỏng vấn `interview-me`).

## Bản ý định

- **Kết quả:** Một nền tảng web đặt vé sự kiện cho nhiều nhà tổ chức (kiểu Ticketbox), bán vé theo hạng vé và số lượng.
- **Người dùng:** Ba vai trò:
  - Người mua: đặt và thanh toán vé.
  - Nhà tổ chức: tạo sự kiện, bán vé, check-in và xem doanh số.
  - Admin: duyệt sự kiện.
- **Vì sao bây giờ:** Bài tập lớn môn "Công nghệ web và dịch vụ trực tuyến" kỳ 20261, nhóm 4 người. Yêu cầu môn học lỏng (chỉ cần là project lập trình web) nhưng cần điểm nhấn kỹ thuật ngang các đề gợi ý.
- **Thành công:** Demo trực tiếp chạy trơn một luồng khép kín:
  1. Nhà tổ chức đăng ký và tạo sự kiện với vài hạng vé.
  2. Admin duyệt sự kiện.
  3. Người mua đặt vé và trả qua sandbox VNPay.
  4. Người mua nhận vé có mã QR.
  5. Nhà tổ chức quét QR để check-in và xem số vé đã bán.

  Thêm màn hai trình duyệt tranh vé cuối cùng mà không bán vượt, và báo cáo theo template của môn.
- **Ràng buộc:** Một người viết toàn bộ mã, ba thành viên còn lại lo báo cáo và thuyết trình (cập nhật 2026-12-02). Mốc tự đặt cho phần mã là 22/12/2026; ngày demo chính thức chưa biết. Stack: React, Node.js/Express REST API, PostgreSQL. Chạy trên máy nhóm bằng Docker.
- **Điểm nhấn kỹ thuật:** Giữ vé tạm 10 phút có hết hạn, chống bán vượt bằng transaction, số vé còn lại cập nhật trực tiếp qua WebSocket.
- **Ngoài phạm vi:**
  - Sơ đồ chọn ghế.
  - Thanh toán tiền thật.
  - Hoàn vé, đổi vé, huỷ vé sau khi đã thanh toán (ghi vào "hướng phát triển" trong báo cáo).
  - Ứng dụng di động.
  - Deploy lên mạng.

## Các quyết định và lý do

| Quyết định | Lý do |
|---|---|
| Nhiều nhà tổ chức, không phải một | Đúng mô hình nhóm muốn; phân quyền theo vai trò là thứ môn học coi trọng. |
| Hạng vé + số lượng, không có sơ đồ ghế | Sơ đồ ghế đòi trình soạn sơ đồ cho từng nhà tổ chức, quá tốn công; phần khó (chống bán vượt) giống nhau ở cả hai hướng. |
| PostgreSQL | Trừ số vé một cách nguyên tử bằng transaction. |
| Sandbox VNPay thay vì giả lập | File gợi ý đề tài coi cổng thanh toán là điểm cộng; ăn khớp với cơ chế giữ vé tạm. |
| Không làm hoàn/đổi/huỷ vé | Tốn 1–2 tuần công một người, lấy từ luồng chính quyết định buổi demo. |
