// Thông báo trong ứng dụng (kênh App) của người đang đăng nhập
import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { asyncHandler } from '../utils.js';

const router = Router();
router.use(authenticate);

const dieuKien = (u) => (u.idKhachHang && u.vaiTro === 'KhachHang'
  ? ['IDKhachHang = ?', u.idKhachHang]
  : ['IDNhanVien = ?', u.idNhanVien]);

router.get('/', asyncHandler(async (req, res) => {
  const [w, id] = dieuKien(req.user);
  const [rows] = await pool.query(
    `SELECT IDThongBao, IDDonHang, LoaiThongBao, TieuDe, NoiDung, DaDoc, ThoiGianGui
       FROM ThongBao WHERE ${w} AND Kenh = 'App' ORDER BY IDThongBao DESC LIMIT 30`, [id]
  );
  res.json({ chuaDoc: rows.filter((r) => !r.DaDoc).length, ds: rows });
}));

router.post('/da-doc', asyncHandler(async (req, res) => {
  const [w, id] = dieuKien(req.user);
  await pool.query(`UPDATE ThongBao SET DaDoc = TRUE WHERE ${w}`, [id]);
  res.json({ ok: true });
}));

export default router;
