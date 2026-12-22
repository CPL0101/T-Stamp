import { kiemTraSmtp } from './services/mail.js';
import express from 'express';
import path from 'node:path';
import cors from 'cors';
import { dungLuongO } from './services/storage.js';
import { config } from './config.js';
import { initDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { HttpError } from './utils.js';
import authRoutes from './routes/auth.js';
import nhanVienRoutes from './routes/nhanVien.js';
import goiRoutes from './routes/goi.js';
import demoRoutes from './routes/demo.js';
import khachHangRoutes from './routes/khachHang.js';
import donHangRoutes from './routes/donHang.js';
import thanhToanRoutes from './routes/thanhToan.js';
import congGiaLapRoutes from './routes/congGiaLap.js';
import dieuPhoiRoutes from './routes/dieuPhoi.js';
import thongBaoRoutes from './routes/thongBao.js';
import fileRoutes from './routes/file.js';
import lichChupRoutes from './routes/lichChup.js';
import chonAnhRoutes from './routes/chonAnh.js';
import phuPhiRoutes from './routes/phuPhi.js';
import doiLichRoutes from './routes/doiLich.js';
import albumRoutes from './routes/album.js';
import hoanTatRoutes from './routes/hoanTat.js';
import baoCaoRoutes from './routes/baoCao.js';
import { startCron } from './services/cron.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', async (_req, res) => res.json({ ok: true, demoMode: config.demoMode, time: new Date().toISOString(), khoAnh: await dungLuongO() }));
app.use('/api/auth', authRoutes);
app.use('/api/nhan-vien', nhanVienRoutes);
app.use('/api/goi', goiRoutes);
app.use('/api/demo', demoRoutes);
app.use('/api/khach-hang', khachHangRoutes);
app.use('/api/don-hang', donHangRoutes);
app.use('/api/thanh-toan', thanhToanRoutes);
app.use('/api/cong-gia-lap', congGiaLapRoutes);
app.use('/api/dieu-phoi', dieuPhoiRoutes);
app.use('/api/thong-bao', thongBaoRoutes);
app.use('/api/file', fileRoutes);
app.use('/api/lich-chup', lichChupRoutes);
app.use('/api/chon-anh', chonAnhRoutes);
app.use('/api/phu-phi', phuPhiRoutes);
app.use('/api/doi-lich', doiLichRoutes);
app.use('/api/album', albumRoutes);
app.use('/api/hoan-tat', hoanTatRoutes);
app.use('/api/bao-cao', baoCaoRoutes);

app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Không tìm thấy API')));

// Bản một dịch vụ (cloud): backend phục vụ luôn giao diện React đã build; mọi đường dẫn khác trả index.html
if (config.publicDir) {
  app.use(express.static(config.publicDir, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(config.publicDir, 'index.html')));
}

// Xử lý lỗi tập trung: lỗi nghiệp vụ trả thông báo, lỗi khác ghi log và trả 500
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, ...err.extra });
  }
  if (err.type === 'entity.too.large') return res.status(413).json({ message: 'File hoặc dữ liệu gửi lên quá lớn' });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Dữ liệu gửi lên không hợp lệ' });
  console.error(err);
  if (err.code === 'ENOSPC' || err.code === 'EDQUOT') {
    return res.status(507).json({ message: `Kho ảnh của máy chủ đã đầy nên không lưu được file. ${config.demoMode ? 'Quản lý có thể bấm "↺ Nạp lại dữ liệu mẫu" trong bảng ⇆ Vai trò để giải phóng (sẽ xóa các đơn tự tạo).' : 'Vui lòng báo quản trị hệ thống.'}` });
  }
  res.status(500).json({ message: 'Lỗi hệ thống, vui lòng thử lại sau' });
});

const { created } = await initDb();
await seedIfEmpty();
startCron();
kiemTraSmtp();
app.listen(config.port, () => {
  console.log(`[api] T-Stamp Studio API chạy tại http://localhost:${config.port} ${created ? '(CSDL vừa được tạo mới)' : ''}`);
});
