import nodemailer from 'nodemailer';
import { config } from '../config.js';

// Gửi email qua SMTP, ba chế độ:
// 1. Không cấu hình SMTP_HOST: in nội dung ra console (chạy thử trên máy).
// 2. SMTP_HOST không có SMTP_USER: Mailpit, hộp thư giả lập trong Docker (http://localhost:8025).
// 3. Có SMTP_USER/SMTP_PASS (ví dụ Gmail + App Password): gửi email thật qua Internet.
// Địa chỉ đuôi .test (tài khoản demo) không có hộp thư thật nên luôn chỉ in ra console.
let transporter = null;
export const guiThat = !!(config.smtp.host && config.smtp.user);
if (config.smtp.host) {
  transporter = nodemailer.createTransport(guiThat
    ? { host: config.smtp.host, port: config.smtp.port, secure: config.smtp.port === 465, auth: { user: config.smtp.user, pass: config.smtp.pass } }
    : { host: config.smtp.host, port: config.smtp.port, secure: false, ignoreTLS: true });
}

// Kiểm tra đăng nhập SMTP lúc khởi động (không in mật khẩu)
export async function kiemTraSmtp() {
  if (!transporter) { console.log('[mail] Chưa cấu hình SMTP: email được in ra console'); return false; }
  try {
    await transporter.verify();
    console.log(`[mail] SMTP sẵn sàng: ${config.smtp.host}${guiThat ? ` (gửi thật bằng ${config.smtp.user})` : ' (hộp thư giả lập)'}`);
    return true;
  } catch (e) {
    console.error(`[mail] Không kết nối được SMTP ${config.smtp.host}: ${e.message}`);
    return false;
  }
}

// Hộp thư demo: giữ 50 email gần nhất trong bộ nhớ để xem tại trang /hop-thu-demo (chỉ khi DEMO_MODE)
const hopThu = [];
let idThu = 0;
export function docHopThuDemo() {
  // Chỉ lộ email gửi tới tài khoản demo đuôi .test, không lộ email của người dùng thật
  return hopThu.filter((m) => /\.test$/i.test(m.to));
}
function luuHopThu(to, subject, html) {
  if (!config.demoMode) return;
  hopThu.unshift({ id: ++idThu, to: String(to).trim(), subject, html, thoiGian: new Date().toISOString() });
  hopThu.length = Math.min(hopThu.length, 50);
}

const inRaConsole = (to, subject, html) =>
  console.log(`[mail] (không gửi) Tới ${to}: ${subject}\n${html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}`);

export async function sendMail({ to, subject, html }) {
  luuHopThu(to, subject, html);
  if (!transporter || (guiThat && /\.test$/i.test(String(to).trim()))) { inRaConsole(to, subject, html); return; }
  try {
    await transporter.sendMail({ from: config.smtp.from, to, subject, html });
    if (guiThat) console.log(`[mail] Đã gửi tới ${to}: ${subject}`);
  } catch (e) {
    console.error('[mail] Lỗi gửi email:', e.message);
    inRaConsole(to, subject, html);
  }
}

export function khungEmail(tieuDe, noiDung) {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #eee;border-radius:12px;overflow:hidden">
  <div style="background:#1f1b16;color:#f5e6c8;padding:18px 24px;font-size:20px;letter-spacing:1px">T-STAMP STUDIO</div>
  <div style="padding:24px;color:#333;line-height:1.6"><h2 style="margin-top:0">${tieuDe}</h2>${noiDung}</div>
  <div style="padding:12px 24px;background:#faf7f2;color:#999;font-size:12px">Email tự động từ hệ thống T-Stamp Studio.</div>
</div>`;
}
