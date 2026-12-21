// XL24 – Gói chụp và dịch vụ phụ trợ: tra cứu công khai + quản lý (chỉ Quản lý studio)
import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate, allow } from '../middleware/auth.js';
import { HttpError, asyncHandler, required } from '../utils.js';

const router = Router();
const LOAI_GOI = ['Cuoi', 'KyYeuCaNhan', 'KyYeuTapThe', 'Khac'];
const LOAI_PT = ['TrangPhuc', 'TrangDiem', 'AnhThem', 'TrangThem', 'LanSuaThem', 'InThem', 'Khac'];

// ---------------------------------------------------------------- Tra cứu công khai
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

// ---------------------------------------------------------------- Quản lý (Quản lý studio)
const quanLy = [authenticate, allow('QuanLy')];

function kiemTraGoi(b) {
  required(b, ['TenGoi', 'LoaiGoi', 'GiaTien', 'ThoiLuongPhut', 'SoBuoiChup', 'SoAnhChinhSua', 'SoTrangAlbum', 'SoLanSuaToiDa', 'SoNgayHauKy', 'PhanTramCoc']);
  if (!LOAI_GOI.includes(b.LoaiGoi)) throw new HttpError(400, 'Loại gói không hợp lệ');
  const so = (k) => Number(b[k]);
  if (!(so('GiaTien') >= 0)) throw new HttpError(400, 'Giá phải ≥ 0');
  if (!(so('ThoiLuongPhut') > 0)) throw new HttpError(400, 'Thời lượng một buổi phải > 0');
  if (!(so('SoBuoiChup') >= 1)) throw new HttpError(400, 'Số buổi chụp phải ≥ 1');
  if (!(so('PhanTramCoc') >= 0 && so('PhanTramCoc') <= 100)) throw new HttpError(400, 'Tỷ lệ cọc phải từ 0 đến 100%');
  for (const k of ['SoAnhChinhSua', 'SoTrangAlbum', 'SoLanSuaToiDa', 'SoNgayHauKy']) {
    if (!(so(k) >= 0) || !Number.isInteger(so(k))) throw new HttpError(400, `${k} phải là số nguyên ≥ 0`);
  }
  return [b.TenGoi.trim(), b.LoaiGoi, b.MoTa || null, so('GiaTien'), so('ThoiLuongPhut'), so('SoBuoiChup'), so('SoAnhChinhSua'),
    so('SoTrangAlbum'), so('SoLanSuaToiDa'), so('SoNgayHauKy'), so('PhanTramCoc')];
}

router.get('/quan-ly', ...quanLy, asyncHandler(async (_req, res) => {
  const [goi] = await pool.query(
    `SELECT g.*, (SELECT COUNT(*) FROM DonHang d WHERE d.IDGoi = g.IDGoi) AS SoDon FROM GoiDichVu g ORDER BY g.TrangThai, g.LoaiGoi, g.GiaTien`
  );
  const [phuTro] = await pool.query(
    `SELECT d.*, (SELECT COUNT(*) FROM ChiTietPhuTro c WHERE c.IDDichVuPT = d.IDDichVuPT) AS SoDon FROM DichVuPhuTro d ORDER BY d.TrangThai, d.LoaiPhuTro`
  );
  res.json({ goi, phuTro });
}));

router.post('/', ...quanLy, asyncHandler(async (req, res) => {
  const v = kiemTraGoi(req.body);
  await pool.query(
    `INSERT INTO GoiDichVu (TenGoi, LoaiGoi, MoTa, GiaTien, ThoiLuongPhut, SoBuoiChup, SoAnhChinhSua, SoTrangAlbum, SoLanSuaToiDa, SoNgayHauKy, PhanTramCoc)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, v
  );
  res.status(201).json({ message: 'Đã thêm gói chụp' });
}));

// Sửa gói: đơn đã đặt giữ nguyên giá (DonHang.GiaGoi lưu giá lúc đặt)
router.put('/:id', ...quanLy, asyncHandler(async (req, res) => {
  const v = kiemTraGoi(req.body);
  const [r] = await pool.query(
    `UPDATE GoiDichVu SET TenGoi=?, LoaiGoi=?, MoTa=?, GiaTien=?, ThoiLuongPhut=?, SoBuoiChup=?, SoAnhChinhSua=?, SoTrangAlbum=?,
            SoLanSuaToiDa=?, SoNgayHauKy=?, PhanTramCoc=? WHERE IDGoi = ?`, [...v, req.params.id]
  );
  if (!r.affectedRows) throw new HttpError(404, 'Không tìm thấy gói');
  res.json({ message: 'Đã cập nhật gói. Các đơn đã đặt vẫn giữ giá cũ.' });
}));

router.patch('/:id/trang-thai', ...quanLy, asyncHandler(async (req, res) => {
  const tt = req.body.trangThai === 'An' ? 'An' : 'HoatDong';
  await pool.query(`UPDATE GoiDichVu SET TrangThai = ? WHERE IDGoi = ?`, [tt, req.params.id]);
  res.json({ message: tt === 'An' ? 'Đã ẩn gói khỏi bảng giá' : 'Đã mở bán lại gói' });
}));

// Gói đã có đơn sử dụng chỉ được ẩn, không được xóa
router.delete('/:id', ...quanLy, asyncHandler(async (req, res) => {
  const [[{ n }]] = await pool.query(`SELECT COUNT(*) AS n FROM DonHang WHERE IDGoi = ?`, [req.params.id]);
  if (n > 0) throw new HttpError(409, `Gói đã có ${n} đơn sử dụng nên không thể xóa, chỉ có thể ẩn.`);
  await pool.query(`DELETE FROM GoiDichVu WHERE IDGoi = ?`, [req.params.id]);
  res.json({ message: 'Đã xóa gói' });
}));

// Dịch vụ phụ trợ
router.post('/phu-tro', ...quanLy, asyncHandler(async (req, res) => {
  const b = req.body;
  required(b, ['TenDichVu', 'LoaiPhuTro', 'DonGia', 'DonViTinh']);
  if (!LOAI_PT.includes(b.LoaiPhuTro)) throw new HttpError(400, 'Loại dịch vụ không hợp lệ');
  if (!(Number(b.DonGia) >= 0)) throw new HttpError(400, 'Đơn giá phải ≥ 0');
  await pool.query(`INSERT INTO DichVuPhuTro (TenDichVu, LoaiPhuTro, DonGia, DonViTinh) VALUES (?, ?, ?, ?)`,
    [b.TenDichVu.trim(), b.LoaiPhuTro, Number(b.DonGia), b.DonViTinh.trim()]);
  res.status(201).json({ message: 'Đã thêm dịch vụ phụ trợ' });
}));

router.put('/phu-tro/:id', ...quanLy, asyncHandler(async (req, res) => {
  const b = req.body;
  required(b, ['TenDichVu', 'LoaiPhuTro', 'DonGia', 'DonViTinh']);
  if (!LOAI_PT.includes(b.LoaiPhuTro)) throw new HttpError(400, 'Loại dịch vụ không hợp lệ');
  if (!(Number(b.DonGia) >= 0)) throw new HttpError(400, 'Đơn giá phải ≥ 0');
  await pool.query(`UPDATE DichVuPhuTro SET TenDichVu=?, LoaiPhuTro=?, DonGia=?, DonViTinh=? WHERE IDDichVuPT=?`,
    [b.TenDichVu.trim(), b.LoaiPhuTro, Number(b.DonGia), b.DonViTinh.trim(), req.params.id]);
  res.json({ message: 'Đã cập nhật dịch vụ phụ trợ' });
}));

router.patch('/phu-tro/:id/trang-thai', ...quanLy, asyncHandler(async (req, res) => {
  const tt = req.body.trangThai === 'An' ? 'An' : 'HoatDong';
  await pool.query(`UPDATE DichVuPhuTro SET TrangThai = ? WHERE IDDichVuPT = ?`, [tt, req.params.id]);
  res.json({ message: tt === 'An' ? 'Đã ẩn dịch vụ' : 'Đã mở bán lại dịch vụ' });
}));

export default router;
