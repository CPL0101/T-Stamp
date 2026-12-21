# Tiến độ xây dựng – bản demo trọn luồng

File này ghi lại đã làm gì và việc tiếp theo, để bất kỳ phiên làm việc nào cũng tiếp tục được.

## Đợt 1 – Nền tảng ✅ (đã chạy thử với MySQL 8.4 cài trên máy – 21/12/2026)
- [x] Cấu trúc thư mục nộp bài (`01_BaoCao`, `02_SourceCode`, `03_Demo`, `HUONG_DAN_CHAY.md`)
- [x] `database/schema.sql`: 23 bảng đúng mục III.4 báo cáo + VIEW `V_TaiChinhDonHang`, `V_CongNoDonHang`
  - Cột bổ sung so với báo cáo: `GoiDichVu.MoTa`, `PhuPhi.LyDoTuChoi`, `GhimNhanXet.NgayTao`, `ThongBao.TieuDe/NoiDung/DaDoc`, `PhienChonAnh.LyDoMoLai`
- [x] Backend tự tạo CSDL khi khởi động lần đầu và nạp dữ liệu mẫu (`seed.js`)
- [x] XL01 Đăng nhập: bcrypt, sai 5 lần khóa 15 phút, quên mật khẩu (link 15 phút, dùng một lần)
- [x] XL23 Đăng ký khách hàng: kiểm tra định dạng, đồng ý NĐ 13/2023, OTP liên kết hồ sơ do Sale tạo hộ
- [x] XL23 Quản lý tài khoản nhân viên: cấp tài khoản + email kích hoạt 24h, đổi vai trò (hiệu lực lần đăng nhập sau), vô hiệu hóa (chặn khi còn việc), kích hoạt lại
- [x] Phân quyền 5 vai trò ở backend (`allow()`, Quản lý kế thừa Sale) và giao diện (`RequireRole`)
- [x] Giao diện: trang chủ + bảng giá gói, đăng nhập/đăng ký/quên/đặt mật khẩu, layout khách hàng, layout quản trị có menu theo vai trò, trang Tài khoản & phân quyền
- [x] Nút "Đổi vai trò nhanh" (chỉ khi DEMO_MODE=true)
- [x] Docker Compose: mysql, mailpit, backend, frontend (nginx); README
- [x] Chạy thử với MySQL 8.4.13 trên máy: tự tạo 23 bảng + dữ liệu mẫu; `npm run test:api` 36/36 đạt; kiểm tra giao diện đăng nhập, menu theo vai trò, chặn truy cập trái quyền
- [ ] Chạy thử bằng Docker Compose (cần cài Docker Desktop) – làm trước khi nộp

## Đợt 2 – Đặt lịch, thanh toán cọc, xếp lịch ✅ (đã kiểm thử 21/12/2026)
- [x] XL24 Quản lý gói và dịch vụ phụ trợ (thêm, sửa, ẩn; gói đã có đơn chỉ được ẩn)
- [x] XL06 Đặt lịch + giữ chỗ 30 phút: giờ mở cửa 08–21, đặt trước ≥ 24h, kiểm tra còn thợ/phòng trong transaction có khóa
- [x] Sale tạo đơn hộ khách, quản lý hồ sơ khách (tra cứu SĐT, ghi chú, đồng ý NĐ 13/2023)
- [x] XL09 Cron hủy giữ chỗ quá hạn (chạy mỗi 60 giây)
- [x] XL07/XL08 Thanh toán cọc: cổng giả lập SandboxPay + IPN (chữ ký HMAC, chống trùng MaGiaoDichCong); thu tại quầy, phiếu thu in được
- [x] XL12 Điều phối lịch chụp: thợ chính/phụ, phòng hoặc ngoại cảnh + thời gian di chuyển, chặn trùng thợ/phòng, phòng bảo trì
- [x] XL02/XL03 Đơn của tôi + timeline tiến độ, chi tiết đơn, chuông thông báo; danh sách & chi tiết đơn cho Sale
- [x] Trang "Tài khoản của tôi" (xem thông tin, đổi mật khẩu) cho mọi vai trò
- [x] Seed: 5 đơn mẫu (Chờ cọc, Đã cọc ×2, Đã xếp lịch, Đã hủy). Đơn Chờ cọc mẫu tự hủy sau 25 phút đúng quy tắc giữ chỗ
- [x] Kiểm thử: `tests/dot2.test.mjs` 35 ca (cùng 36 ca đợt 1 qua `npm run test:api`)

Ghi chú cho đợt sau: khoản thu tại quầy trước khi đủ cọc ghi loại `Coc`, sau đó ghi `ConLai`; loại `PhuThu` dành cho phụ phí phát sinh (đợt 3).

## Đợt 3 – Chụp ảnh, tải ảnh, chọn ảnh ✅ (đã kiểm thử 21/12/2026)
- [x] Kho ảnh kiểu S3: thư mục `backend/storage/<tên CSDL>/` (Docker: volume `anh_data`), truy cập qua đường dẫn có chữ ký HMAC + thời hạn (mô phỏng pre-signed URL: xem 60 phút, tải lên 15 phút)
- [x] XL14 Lịch chụp của tôi; Đã xếp lịch → Đang chụp (từ 30 phút trước giờ chụp) → Hoàn thành; ghi chú phát sinh; đề xuất phụ phí (bắt buộc có ghi chú)
- [x] XL25 Quản lý duyệt / từ chối (bắt buộc lý do) phụ phí; chặn khi đơn Đang in / Hoàn thành / Đã hủy; báo khách và nhiếp ảnh viên
- [x] XL15 Tải ảnh JPEG (kéo thả, thanh tiến độ): bỏ qua trùng tên, sai định dạng, quá 30 MB; kiểm tra chữ ký file JPEG; tác vụ nền tạo preview 1600 px + ảnh thu nhỏ 480 px có watermark (sharp), lỗi thì thử lại mỗi phút
- [x] Đơn → "Đã chụp" khi mọi buổi Hoàn thành, mỗi buổi có ảnh và đã có preview; tạo phiên chọn ảnh (hạn mức = ảnh của gói + ảnh mua thêm) cho khách và từng thành viên kỷ yếu
- [x] XL16 Chọn ảnh online: lưới ảnh, xem lớn + ghi chú cho hậu kỳ, chặn vượt hạn mức, chốt danh sách → tạo album, Deadline = ngày chốt + số ngày hậu kỳ, đơn → "Đang hậu kỳ"; Quản lý mở lại (bắt buộc lý do, chặn khi đã có bản nháp) → đơn quay về "Đã chụp"
- [x] Trang Phê duyệt (Quản lý): tab Phụ phí, tab Mở lại phiên chọn ảnh
- [x] Seed: đơn có buổi chụp hôm nay (15 phút sau khi nạp dữ liệu), đơn Kỷ yếu đang chọn ảnh (24 ảnh mẫu, đã chọn 5/15, 1 phụ phí chờ duyệt), đơn Gia đình đã chốt 18/20 ảnh – Đang hậu kỳ
- [x] Kiểm thử: `tests/dot3.test.mjs` 54 ca (tổng 125 ca qua `npm run test:api`)

Ghi chú: báo cáo dự kiến MinIO; bản demo dùng kho lưu trữ cục bộ có URL ký để chạy được cả khi không có Docker. Chưa làm tải lên chia nhỏ/tải tiếp khi mất mạng (XL15 bước 1).

## Bổ sung – XL13 Đổi lịch buổi chụp ✅ (đã kiểm thử 21/12/2026)
- [x] Sale / Quản lý đổi lịch trong chi tiết đơn: chọn ngày, bảng khung giờ trống (giữ nguyên thời lượng, phòng/địa điểm), bắt buộc lý do
- [x] Chỉ khi còn ≥ 24 giờ trước giờ chụp cũ; Quản lý được đổi gấp do thời tiết; buổi chưa bắt đầu, đơn chưa chụp
- [x] Trùng phòng / hết công suất → báo lỗi kèm gợi ý khung giờ trống trong ngày
- [x] Thợ đang được phân công bị trùng ở giờ mới → gỡ phân công; mất thợ chính → buổi về "Chờ xếp lịch", báo Quản lý xếp lại
- [x] Lý do được ghi vào Ghi chú phát sinh; thông báo khách, nhân viên còn phân công, nhân viên bị gỡ
- [x] Kiểm thử: `tests/xl13.test.mjs` 18 ca (tổng 143 ca qua `npm run test:api`)
- Ghi chú: bảng trạng thái của báo cáo không có chuyển "Đã xếp lịch → Đã cọc", nên khi buổi về "Chờ xếp lịch" đơn vẫn giữ "Đã xếp lịch" cho đến khi Quản lý xếp lại

## Bổ sung – Giờ chụp buổi tối cho ngoại cảnh ✅ (21/12/2026)
- [x] Studio giữ 08:00–21:00; buổi chụp ngoại cảnh được kéo dài đến 23:00 (concept phố đêm, đèn đường)
- [x] Áp dụng ở đặt lịch (khách, Sale tạo hộ), đổi lịch (XL13) và điều phối: buổi kết thúc sau 21:00 không xếp được vào phòng studio
- [x] Kiểm thử thêm 8 ca trong `tests/xl13.test.mjs` (tổng 151 ca)
- Ghi chú cho báo cáo: Bảng 2.15 mục 4 (giờ hoạt động 08:00–21:00) cần bổ sung "ngoại cảnh đến 23:00"

## Đợt 4 – Album, ghim nhận xét, duyệt ✅ (đã kiểm thử 21/12/2026)
- [x] XL12 bước 8 – Phân công hậu kỳ (Quản lý): danh sách album, khối lượng việc của từng hậu kỳ, giao / giao lại (giữ Deadline và bản nháp), thông báo
- [x] Album được giao (Hậu kỳ): thống kê cần làm / yêu cầu sửa / sắp quá hạn / chờ duyệt; thẻ album kèm hạn bản nháp đầu, phiên bản, số ghim mở
- [x] XL17 – Tải bản nháp: đường dẫn ký như ảnh gốc, đúng số trang cam kết, chỉ JPEG, tạo bản xem có watermark; v1, v2…;
      check-list ghim (Đã xử lý / Không thể xử lý + lý do) bắt buộc trước khi tải bản sửa; ảnh khách chọn + ghi chú + tải ảnh gốc
- [x] Chế độ demo: nút "Dàn trang mẫu tự động" tạo trang layout từ ảnh khách đã chọn (thay cho file thiết kế thật)
- [x] XL18 – Khách: album lật trang 2D (bìa + trang đôi, phím ← →, dải thu nhỏ), bấm lên trang để ghim (tọa độ 0–1), xóa ghim của mình,
      gửi yêu cầu sửa (hiện số lượt còn lại, hết lượt → gợi ý mua thêm), duyệt; xem bản cũ (chỉ đọc) và lý do ghim không xử lý được
- [x] Trạng thái đơn: Đang hậu kỳ ⇄ Chờ duyệt layout; mọi album đã duyệt → Chờ tất toán + thông báo số tiền còn lại
- [x] Khóa dòng Album khi gửi yêu cầu sửa / duyệt (hai thành viên gửi cùng lúc chỉ tính lần đầu); thao tác trên bản cũ bị từ chối
- [x] Dữ liệu mẫu: đơn 00008 album chờ phân công · 00009 bản v1 chờ khách duyệt (khach@) · 00010 khách yêu cầu sửa 3 ghim (hauky@)
- [x] Kiểm thử: `tests/dot4.test.mjs` 47 ca (tổng 198 ca qua `npm run test:api`)

## Đợt 5 – Hoàn tất
- XL10 Hủy đơn (hoàn cọc 100% / 50% / 0% theo số ngày trước buổi chụp), hoàn tiền, đóng đơn bỏ ngang
- Thanh toán phần còn lại, XL19 xuất file in (chặn khi còn nợ), XL20 bàn giao + điểm tích lũy, đánh giá
- XL26 Tải ảnh thành phẩm (link 24h)
- XL21/XL05 Chăm sóc khách hàng (cron nhắc lịch, nhắc hạn – mỗi mốc một lần)
- XL22 Báo cáo (dòng tiền, doanh thu, tỷ lệ chốt, hiệu suất hậu kỳ) + xuất Excel/PDF; bảng điều khiển
- Seed đơn ở mọi trạng thái; ảnh chụp màn hình vào `03_Demo/screenshots`; đóng gói file zip nộp bài
