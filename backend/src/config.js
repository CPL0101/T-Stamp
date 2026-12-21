// Cấu hình đọc từ biến môi trường (.env hoặc docker-compose.yml)
const env = process.env;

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
    from: env.SMTP_FROM || 'T-Stamp Studio <no-reply@tstamp.test>',
  },
  // Chế độ demo: bật nút "Đổi vai trò nhanh" và trả mã OTP giả lập về giao diện
  demoMode: (env.DEMO_MODE || 'true') === 'true',
  // Giờ hoạt động studio (dùng ở các đợt sau)
  gioMoCua: 8,
  gioDongCua: 21,
};
