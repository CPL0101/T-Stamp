import { fileURLToPath } from 'node:url';
// Cấu hình đọc từ biến môi trường (.env hoặc docker-compose.yml)
const env = process.env;
// Múi giờ Việt Nam cho mọi phép tính ngày giờ (giờ hoạt động 08:00–21:00, hạn giữ chỗ…)
process.env.TZ = env.TZ || 'Asia/Ho_Chi_Minh';

export const config = {
  port: Number(env.PORT || 4000),
  db: {
    host: env.DB_HOST || '127.0.0.1',
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'tstamp',
    // MySQL 8 dùng caching_sha2_password: cho phép lấy public key khi kết nối không SSL
    // (chỉ dùng trong máy hoặc mạng nội bộ Docker)
    allowPublicKeyRetrieval: true,
  },
  jwtSecret: env.JWT_SECRET || 'doi-chuoi-bi-mat-nay-khi-trien-khai-that',
  jwtExpires: env.JWT_EXPIRES || '8h',
  // Địa chỉ web để tạo đường dẫn trong email (kích hoạt, đặt lại mật khẩu)
  appUrl: env.APP_URL || 'http://localhost:3000',
  smtp: {
    host: env.SMTP_HOST || '',
    port: Number(env.SMTP_PORT || 1025),
    // Gmail: SMTP_HOST=smtp.gmail.com, SMTP_PORT=465, SMTP_USER=<gmail>, SMTP_PASS=<App Password 16 ký tự>
    user: env.SMTP_USER || '',
    pass: (env.SMTP_PASS || '').replace(/\s+/g, ''),
    from: env.SMTP_FROM || (env.SMTP_USER ? `T-Stamp Studio <${env.SMTP_USER}>` : 'T-Stamp Studio <no-reply@tstamp.test>'),
  },
  // Khóa bí mật dùng chung giữa hệ thống và cổng thanh toán (ký/kiểm tra chữ ký IPN)
  gatewaySecret: env.GATEWAY_SECRET || 'tstamp-cong-thanh-toan-gia-lap',
  // Chế độ demo: bật nút "Đổi vai trò nhanh" và trả mã OTP giả lập về giao diện
  demoMode: (env.DEMO_MODE || 'true') === 'true',
  // Kho lưu trữ ảnh: thư mục trên máy chủ, truy cập qua đường dẫn có chữ ký và thời hạn
  // (mô phỏng pre-signed URL của dịch vụ lưu trữ đám mây kiểu S3)
  storage: {
    // mỗi CSDL một thư mục riêng (CSDL kiểm thử không đụng tới ảnh của CSDL demo)
    dir: env.STORAGE_DIR || fileURLToPath(new URL(`../storage/${env.DB_NAME || 'tstamp'}/`, import.meta.url)),
    secret: env.STORAGE_SECRET || env.JWT_SECRET || 'tstamp-storage-secret',
    hanXemPhut: 60,
    hanTaiLenPhut: 15,
    dungLuongToiDaMB: 30,
  },
  // Giờ hoạt động: studio 08:00–21:00; buổi chụp ngoại cảnh được kéo dài đến 23:00 (concept buổi tối)
  gioMoCua: 8,
  gioDongCua: 21,
  gioDongCuaNgoaiCanh: 23,
};
