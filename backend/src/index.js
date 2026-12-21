import express from 'express';
import cors from 'cors';
import { config } from './config.js';
import { initDb } from './db.js';
import { seedIfEmpty } from './seed.js';
import { HttpError } from './utils.js';
import authRoutes from './routes/auth.js';
import nhanVienRoutes from './routes/nhanVien.js';
import goiRoutes from './routes/goi.js';
import demoRoutes from './routes/demo.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

app.get('/api/health', (_req, res) => res.json({ ok: true, demoMode: config.demoMode, time: new Date().toISOString() }));
app.use('/api/auth', authRoutes);
app.use('/api/nhan-vien', nhanVienRoutes);
app.use('/api/goi', goiRoutes);
app.use('/api/demo', demoRoutes);

app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Không tìm thấy API')));

// Xử lý lỗi tập trung: lỗi nghiệp vụ trả thông báo, lỗi khác ghi log và trả 500
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ message: err.message, ...err.extra });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ message: 'Dữ liệu gửi lên không hợp lệ' });
  console.error(err);
  res.status(500).json({ message: 'Lỗi hệ thống, vui lòng thử lại sau' });
});

const { created } = await initDb();
await seedIfEmpty();
app.listen(config.port, () => {
  console.log(`[api] T-Stamp Studio API chạy tại http://localhost:${config.port} ${created ? '(CSDL vừa được tạo mới)' : ''}`);
});
