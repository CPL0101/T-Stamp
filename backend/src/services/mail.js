import nodemailer from 'nodemailer';
import { config } from '../config.js';

// Gửi email qua SMTP. Bản nộp dùng Mailpit (hộp thư giả lập chạy trong Docker,
// xem tại http://localhost:8025) nên không gửi ra Internet.
// Nếu không cấu hình SMTP thì in nội dung ra console.
let transporter = null;
if (config.smtp.host) {
  transporter = nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: false,
    ignoreTLS: true,
  });
}

export async function sendMail({ to, subject, html }) {
  if (!transporter) {
    console.log(`[mail] (không có SMTP) Gửi tới ${to}: ${subject}\n${html.replace(/<[^>]+>/g, ' ')}`);
    return;
  }
  try {
    await transporter.sendMail({ from: config.smtp.from, to, subject, html });
  } catch (e) {
    console.error('[mail] Lỗi gửi email:', e.message);
  }
}

export function khungEmail(tieuDe, noiDung) {
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;border:1px solid #eee;border-radius:12px;overflow:hidden">
  <div style="background:#1f1b16;color:#f5e6c8;padding:18px 24px;font-size:20px;letter-spacing:1px">T-STAMP STUDIO</div>
  <div style="padding:24px;color:#333;line-height:1.6"><h2 style="margin-top:0">${tieuDe}</h2>${noiDung}</div>
  <div style="padding:12px 24px;background:#faf7f2;color:#999;font-size:12px">Email tự động từ hệ thống T-Stamp Studio.</div>
</div>`;
}
