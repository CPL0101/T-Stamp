// XL24 (phần tra cứu) – Danh mục gói chụp và dịch vụ phụ trợ đang bán, xem công khai
import { Router } from 'express';
import { pool } from '../db.js';
import { asyncHandler } from '../utils.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  const params = [];
  let where = `TrangThai = 'HoatDong'`;
  if (req.query.loai) { where += ' AND LoaiGoi = ?'; params.push(req.query.loai); }
  const [rows] = await pool.query(`SELECT * FROM GoiDichVu WHERE ${where} ORDER BY LoaiGoi, GiaTien`, params);
  res.json(rows);
}));

router.get('/phu-tro', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(`SELECT * FROM DichVuPhuTro WHERE TrangThai = 'HoatDong' ORDER BY LoaiPhuTro, DonGia`);
  res.json(rows);
}));

export default router;
