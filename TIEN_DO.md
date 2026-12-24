# Tiến độ xây dựng – bản demo trọn luồng

File này ghi lại đã làm gì và việc tiếp theo, để bất kỳ phiên làm việc nào cũng tiếp tục được.

## Đợt 1 – Nền tảng ✅ (đã chạy thử với MySQL 8.4 cài trên máy – 21/12/2026)
- [x] Cấu trúc thư mục nộp bài (`01_BaoCao`, `02_SourceCode`, `03_Demo`, `HUONG_DAN_CHAY.md`)
- [x] `database/schema.sql`: 23 bảng đúng mục III.4 báo cáo + VIEW `V_TaiChinhDonHang`, `V_CongNoDonHang`
  - Cột bổ sung so với báo cáo: `GoiDichVu.MoTa`, `PhuPhi.LyDoTuChoi`, `GhimNhanXet.NgayTao`, `ThongBao.TieuDe/NoiDung/DaDoc`, `PhienChonAnh.LyDoMoLai`, `DonHang.YeuCauHuy/NgayYeuCauHuy`
- [x] Backend tự tạo CSDL khi khởi động lần đầu và nạp dữ liệu mẫu (`seed.js`)
- [x] XL01 Đăng nhập: bcrypt, sai 5 lần khóa 15 phút, quên mật khẩu (link 15 phút, dùng một lần)
- [x] XL23 Đăng ký khách hàng: kiểm tra định dạng, đồng ý xử lý dữ liệu cá nhân theo Luật 91/2025/QH15, OTP liên kết hồ sơ do Sale tạo hộ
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
- [x] Sale tạo đơn hộ khách, quản lý hồ sơ khách (tra cứu SĐT, ghi chú, đồng ý xử lý dữ liệu cá nhân theo Luật 91/2025/QH15)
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

## Đợt 5 – Hoàn tất ✅ (đã kiểm thử 21/12/2026)
- **Tất toán:** khách thanh toán phần còn lại qua cổng giả lập hoặc Sale thu tại quầy; đủ tiền thì hậu kỳ nhận thông báo xuất file.
- **XL19 Xuất file in** (Hậu kỳ, `/quan-tri/xuat-file`): chặn khi còn nợ; mỗi trang 300 dpi, CMYK, lề xén 3 mm; đồng thời tạo ảnh thành phẩm. Album xuất xong → đơn "Đang in".
- **XL20 Bàn giao** (Sale, nút trong chi tiết đơn): Đang in → Hoàn thành, hạn lưu trữ 6 tháng, cộng điểm tích lũy (1 điểm / 100.000 đ). **Đánh giá** 1–5 sao, mỗi đơn một lần; ≤ 2 sao báo Quản lý.
- **XL26 Ảnh thành phẩm** (khách, `/don-cua-toi/:id/thanh-pham`): file không watermark, link 24 giờ, nút tải tất cả.
- **XL10 Hủy đơn:** khách gửi yêu cầu (đơn chưa cọc thì hủy ngay); Quản lý xác nhận/từ chối ở tab "Hủy đơn & hoàn tiền" trang Phê duyệt. Mức hoàn theo số ngày lịch trước buổi chụp đầu: ≥ 7 ngày 100%, 3–6 ngày 50%, < 3 ngày 0%. Hủy → hủy buổi chụp, gỡ ekip, tạo lệnh hoàn tiền "Chờ xử lý" để Sale xác nhận đã chuyển khoản. Đơn đã chụp chỉ đóng bỏ ngang (không hoàn) khi khách im lặng > 30 ngày sau lần nhắc cuối.
- **XL21 Chăm sóc khách hàng:** cron tự nhắc lịch chụp trước 24 giờ (khách + ekip), nhắc chọn ảnh / duyệt layout / tất toán vào ngày 3, 6, 9, nhắc đánh giá sau 3 ngày; mỗi mốc gửi một lần. Trang Sale `/quan-tri/cham-soc`: danh sách cần nhắc + gửi nhắc thủ công (giới hạn 12 giờ), đánh giá thấp, lệnh hoàn tiền.
- **XL27 Lưu trữ:** nhắc trước 7 ngày, quá hạn thì xóa file ảnh và đánh dấu `DaXoaFile`.
- **XL22 Báo cáo** (`/quan-tri/bao-cao`): dòng tiền (trừ hoàn tiền), doanh thu ghi nhận, tỷ lệ chốt đơn, theo gói, khách mới/quay lại, nguồn khách, điểm đánh giá, hiệu suất hậu kỳ (bản nháp đầu đúng hạn) và nhiếp ảnh; xuất Excel (CSV UTF-8). **Bảng điều khiển** Quản lý: việc chờ xử lý, lịch chụp hôm nay, đơn theo trạng thái.
- **Cột thêm:** `DonHang.YeuCauHuy`, `DonHang.NgayYeuCauHuy` (yêu cầu hủy chờ Quản lý xác nhận).
- **Dữ liệu mẫu mới:** đơn 11 chờ tất toán (khach4), 12 đang in (khach2), 13 hoàn thành chưa đánh giá (khach), 14 hoàn thành 2★ (khach3), 15 bỏ ngang (khach2); đơn 2 có yêu cầu hủy.
- Kiểm thử: `tests/dot5.test.mjs` 52 ca; toàn bộ `npm run test:api` **250/250 đạt**.
- **Khác báo cáo:** báo cáo xuất CSV (mở bằng Excel), chưa xuất PDF; Zalo/SMS là giả lập.

## Bổ sung – Triển khai cloud (Railway) (22/12/2026)
- `Dockerfile` gốc: image một dịch vụ (backend phục vụ luôn giao diện), `railway.json` (healthcheck `/api/health`).
- Đọc `MYSQL_URL`, `RAILWAY_PUBLIC_DOMAIN` (đường dẫn trong email), `RAILWAY_VOLUME_MOUNT_PATH` (kho ảnh).
- Trang **Hộp thư demo** `/hop-thu-demo`: email gửi tới tài khoản `@tstamp.test` (không lộ email người dùng thật); lối vào trong nút ⇆ Vai trò.
- `RESET_HANG_DEM=true`: 03:00 mỗi đêm xóa dữ liệu và nạp lại dữ liệu mẫu.
- Dockerfile tự kiểm tra và cài bù gói native của sharp (npm có lúc bỏ sót trên Alpine).
- Đã giả lập môi trường Railway bằng Docker trên máy: 250/250 ca kiểm thử đạt.
- **Đã triển khai thật:** https://t-stamp-production.up.railway.app (cần biến `PORT=4000` khớp cổng của domain). Đã kiểm tra đăng nhập, đơn hàng, báo cáo, tải ảnh, hộp thư demo.

- **Sửa lỗi múi giờ (22/12/2026):** MySQL trên Railway chạy giờ UTC; trước đây chỉ một kết nối trong pool được đặt `+07:00`, các kết nối khác ghi giờ lệch 7 tiếng nên đơn vừa tạo đã "quá hạn giữ chỗ". Nay đặt múi giờ cho mọi kết nối; đã kiểm thử 250/250 trên MySQL chạy giờ UTC.
- Nút **↺ Nạp lại dữ liệu mẫu** cho Quản lý trong bảng ⇆ Vai trò (chỉ chế độ demo).

## Bổ sung – Đoạn tất toán → hoàn thành (22/12/2026)
- Đơn đã thu đủ vẫn ở trạng thái `ChoTatToan` theo báo cáo (chỉ chuyển "Đang in" khi hậu kỳ xuất file), nhưng giao diện hiện **"Đã tất toán · chờ xuất file"**; có bộ lọc riêng và ô đếm ở Bảng điều khiển.
- Sale/Quản lý có nút **Nhắc hậu kỳ xuất file** (mỗi giờ một lần); Quản lý nhận thông báo khi đơn tất toán và khi đơn chờ bàn giao.
- Sửa lỗi: khách đã trả đủ vẫn bị nhắc tất toán và vẫn có thể bị đóng bỏ ngang; khách trả đủ trước khi duyệt album thì hậu kỳ không nhận được việc.
- **Khách không in album** (`DonHang.HinhThucNhan` = `InAlbum`/`FileSo`): chọn được đến khi xuất file; hậu kỳ xuất trang album file số, đơn chuyển thẳng `ChoTatToan → HoanThanh`; giá không đổi.
- **Cần bổ sung vào báo cáo:** cột `DonHang.HinhThucNhan`; chuyển trạng thái "Chờ tất toán → Hoàn thành" khi khách không in (bảng chuyển trạng thái, XL19, XL20).
- Menu nhân viên thu gọn (☰) trên màn hình hẹp. Kiểm thử: 268/268.

## Việc còn lại trước khi nộp
- ✅ Đã chạy thử `docker compose up -d --build` với Docker Desktop (22/12/2026): 4 container chạy, CSDL + dữ liệu mẫu tự tạo, email đến Mailpit, toàn bộ 250/250 ca kiểm thử đạt trên bản Docker. Đã bổ sung font cho image backend (trước đó chữ watermark hiện thành ô vuông).
- Nên nhờ một máy khác (chưa từng chạy dự án) clone từ GitHub và chạy thử lần cuối.
- Chụp màn hình vào `03_Demo/screenshots`, quay video demo, đóng gói file zip nộp bài.

## Bổ sung – Kiểm tra và gửi bộ ảnh cho khách (XL14, XL15) ✅ (đã kiểm thử 22/12/2026)
- [x] Đơn không còn tự sang "Đã chụp" ngay khi có ảnh đầu tiên: nhiếp ảnh viên kiểm tra bộ ảnh rồi bấm **"Gửi ảnh cho khách"** cho từng buổi chụp (`BuoiChup.NgayGuiAnh`)
- [x] Sau khi gửi vẫn thêm, xóa ảnh được cho đến khi khách chốt danh sách; đánh dấu nhiều ảnh để xóa một lần
- [x] Xóa ảnh khách đã chọn phải xác nhận; khách nhận thông báo và được chọn ảnh khác thay thế; luôn còn ít nhất một ảnh
- [x] Khách đã chốt: Quản lý mở lại phiên chọn ảnh thì nhiếp ảnh viên sửa tiếp được
- [x] Nhắc ekip một lần nếu buổi chụp xong quá 24 giờ mà chưa gửi ảnh
- [x] Kiểm thử: `tests/dot3.test.mjs` tăng lên 77 ca (tổng 291 ca qua `npm run test:api`)
- **Cần bổ sung vào báo cáo:** cột `BuoiChup.NgayGuiAnh`; điều kiện chuyển "Đã xếp lịch → Đã chụp"; XL14, XL15; số ca kiểm thử.

## Bổ sung – Tua đến giờ chụp khi trình diễn ✅ (đã kiểm thử 22/12/2026)
- [x] Nút **"⏩ Tua đến giờ chụp (demo)"** ở Lịch chụp của tôi: dời buổi chụp đã xếp lịch về thời điểm hiện tại, giữ nguyên thời lượng, phòng và ekip (`POST /api/demo/buoi/:id/den-gio`)
- [x] Chỉ có ở chế độ demo và chỉ cho nhiếp ảnh viên được phân công; quy tắc "bắt đầu từ 30 phút trước giờ chụp" (XL14) giữ nguyên nên không cần sửa báo cáo
- [x] Kiểm thử: `tests/vongdoi.test.mjs` 23 ca, chạy trọn vòng đời một đơn mới từ đặt lịch đến đánh giá (tổng 314 ca qua `npm run test:api`)

## Sửa lỗi – Tải bản nháp album báo "Lỗi hệ thống" trên Railway (22/12/2026)
- **Nguyên nhân:** ổ lưu ảnh trên Railway đầy. Ảnh máy ảnh nặng 5–15 MB, album 35 trang cần vài trăm MB; mỗi lượt tải lỗi còn để lại các trang đã tải.
- [x] Bản cloud thu nhỏ ảnh tải lên còn cạnh ngắn 2000 px (`ANH_CANH_NGAN_TOI_DA`, 0 = tắt); bản chạy trên máy và Docker vẫn giữ nguyên ảnh gốc
- [x] Bắt đầu lượt tải mới thì xóa các trang của lượt lỗi trước; mỗi giờ dọn file tải dở quá 2 giờ
- [x] Ảnh thành phẩm dùng liên kết cứng tới ảnh gốc nên không tốn thêm chỗ; ghi hỏng không để lại file dở
- [x] Ổ đầy thì báo rõ (mã 507) thay cho "Lỗi hệ thống"; `/api/health` có thêm dung lượng kho ảnh
- [x] Kiểm thử: 315/315 ca; thử riêng 35 trang ảnh 24 MP trên ổ 450 MB, từ lúc ổ đầy đến khi xuất file in


## Sửa – Đơn nhiều buổi mới xếp lịch một phần (23/12/2026)
- **Hiện tượng:** gói 2 buổi mới xếp 1 buổi thì đơn vẫn là "Đã cọc", nên chưa bắt đầu chụp và chưa có nút tua; trang Lịch chụp của tôi không nói lý do mà còn hiện "Mở lúc …".
- [x] Thẻ buổi chụp ghi rõ đơn còn bao nhiêu buổi chưa xếp lịch; nút "Bắt đầu chụp" chỉ bật khi đơn đã xếp đủ lịch. Quy tắc trong báo cáo giữ nguyên.
- [x] Kiểm thử: `tests/vongdoi.test.mjs` tăng lên 28 ca (tổng 320 ca)
