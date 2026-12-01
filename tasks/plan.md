# Kế hoạch triển khai: Nền tảng đặt vé sự kiện — V1

Spec nguồn: [SPEC.md](../SPEC.md). Danh sách việc chi tiết: [todo.md](todo.md).

## Tổng quan

Một người viết toàn bộ mã, xong trong ba tuần (02/12 đến 22/12/2026). Ba thành viên còn lại lo báo cáo, sơ đồ use case, thuyết trình và các việc không phải viết mã. Ngày demo chưa biết; 22/12 là mốc tự đặt.

Vì chỉ có một người viết mã, các việc xếp thành một hàng tuần tự. Mỗi việc là một lát cắt dọc (API, giao diện và kiểm thử của một tính năng), và sau mỗi việc hệ thống vẫn chạy được.

## Quyết định về cách làm

- **Schema viết một lần ngay từ đầu (T2).** Viết đủ bảy bảng ngay để không phải sửa migration liên tục về sau.
- **Tuần 1 dựng phần đơn giản nhưng cần có trước:** đăng nhập, sự kiện, duyệt. Đây chủ yếu là CRUD, số việc nhiều nhưng mỗi việc nhẹ.
- **Tuần 2 dành trọn cho phần khó:** giữ vé chống bán vượt và VNPay. Không xếp việc gì khác vào tuần này.
- **Đăng ký VNPay bắt đầu ngày đầu tiên** và giao cho một thành viên khác, vì đây là phụ thuộc bên ngoài và phải có khoá trước ngày 11/12.
- **Mỗi việc một nhánh và một commit gọn**, gộp vào `main` khi kiểm thử chạy qua.

## Ai làm gì

| Người | Việc |
|---|---|
| Người viết mã | T1 đến T23, trừ phần đăng ký trong T3. |
| Ba thành viên còn lại | Đăng ký tài khoản VNPay sandbox (T3), sơ đồ use case, báo cáo (T24), chạy thử theo kịch bản demo và ghi lỗi, chuẩn bị thuyết trình. |

## Lịch theo tuần

| Tuần | Việc | Mục tiêu |
|---|---|---|
| 1 (02–08/12) | T1–T9 | Nhà tổ chức tạo sự kiện, admin duyệt, sự kiện hiện công khai. |
| 2 (09–15/12) | T10–T15 | Người mua giữ vé, trả tiền qua sandbox VNPay, đơn chuyển `PAID`. |
| 3 (16–22/12) | T16–T23 | Vé QR, check-in, thống kê, cập nhật trực tiếp, dữ liệu demo, sửa lỗi. |
| Song song từ tuần 1 | T24 | Báo cáo và sơ đồ use case, do các thành viên khác làm. |

## Phụ thuộc

```
T1 khung dự án
 └─ T2 schema + seed admin
     └─ T4 đăng nhập ─ T5 khung giao diện
         └─ T6 sự kiện nháp ─ T7 hạng vé ─ T8 gửi duyệt và duyệt ─ T9 trang công khai
             └─ T10 giữ vé ─ T11 hết hạn ─ T12 giao diện đặt vé
                 └─ T13 URL thanh toán (cần T3) ─ T14 xác nhận thanh toán ─ T15 trang kết quả
                     ├─ T16 vé QR ─ T17 check-in ─ T18 thống kê
                     └─ T19 đẩy số vé ─ T20 giao diện cập nhật trực tiếp
T21 kiểm thử phân quyền, T22 dữ liệu demo, T23 sửa lỗi: sau khi mọi route đã có.
```

## Các mốc kiểm tra

| Mốc | Ngày | Điều kiện |
|---|---|---|
| Sự kiện | 08/12 | `docker compose up --build` chạy; nhà tổ chức tạo sự kiện, admin duyệt, khách thấy sự kiện; đã nộp đơn đăng ký VNPay. |
| Thanh toán | 15/12 | Kiểm thử 50 yêu cầu tranh 10 vé chạy qua; trả tiền qua sandbox xong thì đơn `PAID` và vé được phát hành. |
| Hoàn thành | 22/12 | Tiêu chí thành công 1–12 trong spec đều đạt; chạy kịch bản demo hai lần trên máy sạch không lỗi. |

## Rủi ro và cách giảm

| Rủi ro | Mức độ | Cách giảm |
|---|---|---|
| Chỉ một người viết mã: ốm hoặc bận thi là dừng cả dự án | Cao | Giữ thứ tự cắt bên dưới. Kịch bản demo và README đủ rõ để thành viên khác tự dựng và chạy thử được. |
| VNPay duyệt tài khoản sandbox chậm | Cao | Đăng ký ngày 02/12. Nếu đến 11/12 chưa có khoá, viết một cổng giả chạy cục bộ (ký và chuyển hướng giống VNPay) để T14 và T15 không bị chặn, rồi đổi sang sandbox thật khi có khoá. |
| Tham số VNPay trong spec sai so với tài liệu | Trung bình | T3 đối chiếu tài liệu chính thức và sửa spec trước khi viết T13. |
| IPN không gọi được vào máy cục bộ | Thấp | Demo dùng Return URL; cả hai đường gọi chung một hàm nên kiểm thử phủ được cả IPN. |
| Camera quét QR không mở trên điện thoại vì trang không chạy HTTPS | Trung bình | Camera hoạt động trên `localhost`, nên demo quét bằng webcam laptop. Luôn có ô nhập mã tay làm phương án dự phòng. |
| Trượt tiến độ | Trung bình | Cắt theo thứ tự: T19 và T20 (thay bằng làm mới số vé định kỳ 5 giây), rồi T18 (thống kê chỉ còn tổng số vé đã bán), rồi lọc theo ngày ở T9. Không cắt T10, T14, T17. |

## Câu hỏi còn mở

1. Ngày demo chính thức. Khi biết, kiểm tra lại xem mốc 22/12 có còn dư thời gian không.
2. Thành viên nào nhận việc đăng ký VNPay sandbox?
