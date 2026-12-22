# T-Stamp Studio – Hệ thống quản lý studio chụp ảnh và thiết kế album cưới, kỷ yếu

Đồ án môn **Nhập môn Công nghệ phần mềm** – Nhóm 6 – Học viện Công nghệ Bưu chính Viễn thông cơ sở TP. HCM
Giảng viên hướng dẫn: Nguyễn Thị Bích Nguyên

| Thành viên | MSSV | Vai trò |
|---|---|---|
| Cao Phú Lộc | N24DCPT026 | Trưởng nhóm |
| Trần Nguyễn Cẩm Quỳnh | N24DCPT049 | Thành viên |
| Bùi Trần Quốc Bảo | N24DCPT004 | Thành viên |

---

## 1. Chạy nhanh bằng Docker (khuyên dùng)

**Yêu cầu:** cài [Docker Desktop](https://www.docker.com/products/docker-desktop/) và mở Docker Desktop lên.

```bash
git clone https://github.com/CPL0101/T-Stamp.git
cd T-Stamp
docker compose up -d --build
```
(Nếu dùng thư mục nộp bài dạng zip thì thay hai dòng đầu bằng `cd 02_SourceCode`.)

Lần đầu mất khoảng 3–5 phút (tải image, build, tạo CSDL và nạp dữ liệu mẫu). Sau đó mở:

| Địa chỉ | Nội dung |
|---|---|
| http://localhost:3000 | Ứng dụng web (khách hàng và nhân viên) |
| http://localhost:8025 | Hộp thư giả lập: xem email kích hoạt tài khoản, đặt lại mật khẩu, thông báo… |
| localhost:3307 | MySQL (user `root`, mật khẩu `tstamp_root_2026`) nếu muốn xem dữ liệu bằng MySQL Workbench |

Dừng hệ thống: `docker compose down` · Xóa toàn bộ dữ liệu để chạy lại từ đầu: `docker compose down -v`

## 2. Tài khoản demo

Mật khẩu chung cho mọi tài khoản demo: **`Tstamp@2026`**

| Vai trò | Email | Họ tên |
|---|---|---|
| Quản lý studio | quanly@tstamp.test | Nguyễn Minh Quân |
| Sale | sale@tstamp.test | Trần Thu Hà |
| Sale | sale2@tstamp.test | Lê Hoàng Yến |
| Nhiếp ảnh viên | nhiepanh@tstamp.test | Phạm Đức Anh |
| Nhiếp ảnh viên | nhiepanh2@tstamp.test | Võ Thành Long |
| Hậu kỳ | hauky@tstamp.test | Đặng Bảo Ngọc |
| Hậu kỳ | hauky2@tstamp.test | Huỳnh Gia Khang |
| Khách hàng | khach@tstamp.test | Lý Thanh Tùng |
| Khách hàng | khach2@tstamp.test | Ngô Mỹ Linh |
| Khách hàng | khach3@tstamp.test | Bùi Quốc Huy |
| Khách hàng | khach4@tstamp.test | Mai Phương Thảo |

**Đổi vai trò nhanh:** góc phải dưới màn hình có nút **⇆ Vai trò** (chỉ hiện ở chế độ demo) để chuyển sang tài khoản vai trò khác mà không cần đăng xuất.

**Không phải chờ đến ngày chụp:** sau khi Quản lý xếp lịch, đổi sang nhiếp ảnh viên được phân công, vào **Lịch chụp của tôi** và bấm **⏩ Tua đến giờ chụp (demo)**. Buổi chụp được dời về hiện tại và bấm **Bắt đầu chụp** được ngay.
**Demo nhiều vai trò cùng lúc:** mỗi tab trình duyệt giữ phiên đăng nhập riêng, nên có thể mở nhiều tab, mỗi tab một vai trò.

**Demo đăng ký có OTP liên kết hồ sơ cũ:** đăng ký tài khoản mới với số điện thoại `0912000099` (hồ sơ do Sale tạo hộ, chưa có tài khoản). Hệ thống yêu cầu OTP; ở chế độ demo mã OTP hiển thị ngay trên màn hình.

## 3. Công nghệ

| Thành phần | Công nghệ |
|---|---|
| Giao diện | ReactJS 18 + Vite, React Router |
| API | Node.js 22 + Express |
| CSDL | MySQL 8.4 (23 bảng, đúng thiết kế Chương III của báo cáo) |
| Bảo mật | Mật khẩu băm bcrypt, JWT, phân quyền theo 5 vai trò ở cả backend và giao diện |
| Email | Nodemailer + Mailpit (hộp thư giả lập); tùy chọn gửi thật qua Gmail SMTP |
| Triển khai | Docker Compose (mysql, mailpit, backend, frontend/nginx) |

Các dịch vụ bên ngoài trong báo cáo được thay bằng bản chạy cục bộ để hệ thống hoạt động khép kín, không cần Internet:
AWS S3 → kho ảnh cục bộ có đường dẫn ký HMAC + thời hạn (giống pre-signed URL), cổng VNPay/MoMo → cổng thanh toán giả lập (có IPN, kiểm tra chữ ký), SMS/Zalo ZNS → thông báo trong ứng dụng, email → Mailpit.

## 4. Cấu trúc thư mục

```
02_SourceCode/
├── docker-compose.yml       Chạy toàn bộ hệ thống
├── database/schema.sql      Lược đồ 23 bảng + VIEW tính công nợ (mục III.4, III.5 báo cáo)
├── backend/                 API Node.js/Express
│   └── src/
│       ├── index.js         Khởi động server, tự tạo CSDL và nạp dữ liệu mẫu
│       ├── seed.js          Dữ liệu mẫu và tài khoản demo
│       ├── middleware/      Xác thực JWT, phân quyền theo vai trò
│       ├── routes/          Các API theo nghiệp vụ (auth, nhân viên, gói…)
│       └── services/        Gửi email, token kích hoạt / đặt lại mật khẩu
└── frontend/                Giao diện React
    └── src/
        ├── pages/           Các màn hình
        ├── components/      Layout khách hàng / quản trị, nút đổi vai trò
        └── menu.js          Menu theo vai trò
```

## 5. Chạy không dùng Docker (dự phòng)

Yêu cầu: Node.js ≥ 20 và MySQL 8 đang chạy.

```bash
# Backend
cd backend
cp .env.example .env      # sửa DB_PASSWORD cho đúng MySQL của máy
npm install
npm run dev               # tự tạo CSDL "tstamp" và dữ liệu mẫu, chạy tại cổng 4000

# Frontend (mở terminal khác)
cd frontend
npm install
npm run dev               # mở http://localhost:3000
```

Kiểm thử API (khi backend đang chạy): `npm run test:api`. Nên chạy trên CSDL riêng để không làm bẩn dữ liệu demo:
`DB_NAME=tstamp_test npm run seed:reset`, chạy backend thứ hai với `PORT=4001 DB_NAME=tstamp_test`, rồi `API=http://localhost:4001/api DB_NAME=tstamp_test npm run test:api`.
Khi không cấu hình SMTP, nội dung email (đường dẫn kích hoạt, đặt lại mật khẩu) được in ra terminal của backend.
Tạo lại CSDL từ đầu: `npm run seed:reset` (trong thư mục backend).

### Gửi email thật qua Gmail (tùy chọn)
1. Dùng một Gmail riêng cho hệ thống, bật **xác minh 2 bước**, rồi tạo **App Password** tại https://myaccount.google.com/apppasswords.
2. Điền vào `backend/.env` (chạy trên máy) hoặc file `.env` cạnh `docker-compose.yml` (chạy Docker):
   ```
   SMTP_HOST=smtp.gmail.com
   SMTP_PORT=465
   SMTP_USER=gmail-cua-he-thong@gmail.com
   SMTP_PASS=app-password-16-ky-tu
   ```
3. Thử: `npm run thu-email -- dia-chi-nhan@gmail.com` (trong thư mục backend), rồi khởi động lại backend.

Tài khoản demo đuôi `@tstamp.test` không có hộp thư thật nên email của chúng vẫn chỉ in ra terminal. Muốn nhận email quên mật khẩu, hãy đăng ký một tài khoản bằng Gmail thật. **Không commit file `.env`.**

## 6. Triển khai lên Internet (Railway)

Bản cloud dùng `Dockerfile` ở thư mục gốc: **một dịch vụ** (backend Node phục vụ luôn giao diện React) + **MySQL** + **volume** lưu ảnh. File `railway.json` khai báo sẵn cách build và kiểm tra sức khỏe (`/api/health`).

1. Railway → **New Project → Deploy from GitHub repo** → chọn repo này. Railway tự build bằng `Dockerfile`.
2. Trong project: **+ Create → Database → MySQL**.
3. Mở dịch vụ web → tab **Variables**, thêm:

   | Biến | Giá trị |
   |---|---|
   | `MYSQL_URL` | `${{MySQL.MYSQL_URL}}` (tham chiếu tới dịch vụ MySQL) |
   | `DB_NAME` | `tstamp` |
   | `JWT_SECRET` | một chuỗi ngẫu nhiên dài |
   | `DEMO_MODE` | `true` (bản demo công khai) |
   | `RESET_HANG_DEM` | `true` (03:00 mỗi đêm nạp lại dữ liệu mẫu) |
   | `PORT` | `4000` (phải trùng cổng khai báo ở bước 5, nếu không sẽ lỗi 502) |

4. Dịch vụ web → chuột phải → **Attach Volume**, mount path `/data` (ảnh được lưu bền, không mất khi khởi động lại).
5. Dịch vụ web → **Settings → Networking → Generate Domain**, cổng `4000`. Link dạng `https://<ten>.up.railway.app`.

Lần chạy đầu backend tự tạo 23 bảng và nạp dữ liệu mẫu (khoảng 1–2 phút). Email của tài khoản demo xem tại `/hop-thu-demo`; muốn gửi email thật, thêm các biến `SMTP_*` như mục 5.

## 7. Xử lý lỗi thường gặp

| Hiện tượng | Cách xử lý |
|---|---|
| `port is already allocated` (3000, 3307 hoặc 8025) | Tắt ứng dụng đang dùng cổng đó, hoặc sửa cổng bên trái trong `docker-compose.yml` (ví dụ `"3001:80"`) |
| `Cannot connect to the Docker daemon` | Mở Docker Desktop và chờ đến khi biểu tượng báo đang chạy |
| Trang web báo lỗi kết nối ngay sau khi chạy | Backend đang chờ MySQL khởi động lần đầu; chờ thêm 30–60 giây rồi tải lại. Xem log: `docker compose logs backend` |
| Muốn làm lại dữ liệu mẫu | `docker compose down -v` rồi `docker compose up -d` |

Tiến độ xây dựng từng đợt: xem [TIEN_DO.md](TIEN_DO.md).
