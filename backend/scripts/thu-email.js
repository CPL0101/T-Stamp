// Gửi một email thử để kiểm tra cấu hình SMTP trong .env
// Cách dùng: npm run thu-email -- dia-chi-nhan@gmail.com
import { config } from '../src/config.js';
import { kiemTraSmtp, sendMail, khungEmail, guiThat } from '../src/services/mail.js';

const to = process.argv[2];
if (!to) { console.log('Cách dùng: npm run thu-email -- dia-chi-nhan@gmail.com'); process.exit(1); }
if (!(await kiemTraSmtp())) process.exit(1);
if (!guiThat) console.log('Lưu ý: chưa có SMTP_USER nên email không ra Internet.');
await sendMail({ to, subject: 'T-Stamp Studio – email thử', html: khungEmail('Cấu hình email hoạt động', `<p>Email này được gửi từ ${config.smtp.host} lúc ${new Date().toLocaleString('vi-VN')}.</p>`) });
process.exit(0);
