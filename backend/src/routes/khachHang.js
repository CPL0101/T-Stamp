// Hồ sơ khách hàng: Sale/Quản lý quản lý hồ sơ (Bảng 2.16 mục 2); khách xem/sửa hồ sơ của mình
import { Router } from 'express';
import { pool } from '../db.js';
import { authenticate, allow } from '../middleware/auth.js';
import { HttpError, asyncHandler, required, EMAIL_RE, SDT_RE } from '../utils.js';

const router = Router();
router.use(authenticate);
const NGUON = ['Website', 'Facebook', 'Zalo', 'DienThoai', 'TrucTiep'];

// ---------------------------------------------------------------- Khách hàng: hồ sơ của tôi
router.get('/toi', allow('KhachHang'), asyncHandler(async (req, res) => {
  const [[kh]] = await pool.query(
    `SELECT kh.*, nd.Email AS EmailDangNhap, nd.NgayTao AS NgayTaoTaiKhoan,
            (SELECT COUNT(*) FROM DonHang d WHERE d.IDKhachHang = kh.IDKhachHang) AS SoDon
       FROM KhachHang kh JOIN NguoiDung nd ON nd.IDNguoiDung = kh.IDNguoiDung WHERE kh.IDKhachHang = ?`, [req.user.idKhachHang]
  );
  res.json(kh);
}));

router.patch('/toi', allow('KhachHang'), asyncHandler(async (req, res) => {
  const hoTen = String(req.body.hoTen || '').trim();
  if (!hoTen) throw new HttpError(400, 'Họ tên không được để trống');
  await pool.query(`UPDATE KhachHang SET HoTen = ? WHERE IDKhachHang = ?`, [hoTen, req.user.idKhachHang]);
  res.json({ message: 'Đã cập nhật thông tin' });
}));

// ---------------------------------------------------------------- Sale / Quản lý
router.get('/', allow('Sale'), asyncHandler(async (req, res) => {
  const q = `%${String(req.query.q || '').trim()}%`;
  const [rows] = await pool.query(
    `SELECT kh.*, (kh.IDNguoiDung IS NOT NULL) AS CoTaiKhoan,
            (SELECT COUNT(*) FROM DonHang d WHERE d.IDKhachHang = kh.IDKhachHang) AS SoDon,
            (SELECT MAX(d.NgayTao) FROM DonHang d WHERE d.IDKhachHang = kh.IDKhachHang) AS DonGanNhat
       FROM KhachHang kh
      WHERE kh.HoTen LIKE ? OR kh.SoDienThoai LIKE ? OR kh.Email LIKE ?
      ORDER BY kh.IDKhachHang DESC LIMIT 200`, [q, q, q]
  );
  res.json(rows);
}));

router.get('/:id', allow('Sale'), asyncHandler(async (req, res) => {
  const [[kh]] = await pool.query(`SELECT kh.*, (kh.IDNguoiDung IS NOT NULL) AS CoTaiKhoan FROM KhachHang kh WHERE kh.IDKhachHang = ?`, [req.params.id]);
  if (!kh) throw new HttpError(404, 'Không tìm thấy khách hàng');
  const [donHang] = await pool.query(
    `SELECT d.IDDonHang, d.MaDonHang, d.TrangThai, d.NgayTao, g.TenGoi, v.TongGiaTri, v.TienConLai
       FROM DonHang d JOIN GoiDichVu g ON g.IDGoi = d.IDGoi JOIN V_CongNoDonHang v ON v.IDDonHang = d.IDDonHang
      WHERE d.IDKhachHang = ? ORDER BY d.NgayTao DESC`, [req.params.id]
  );
  res.json({ ...kh, donHang });
}));

// Tạo hồ sơ cho khách đặt qua điện thoại/Facebook (chỉ khi khách đồng ý lưu thông tin)
router.post('/', allow('Sale'), asyncHandler(async (req, res) => {
  const b = req.body;
  required(b, ['hoTen', 'soDienThoai']);
  const sdt = String(b.soDienThoai).trim();
  if (!SDT_RE.test(sdt)) throw new HttpError(400, 'Số điện thoại phải gồm đúng 10 chữ số, bắt đầu bằng 0');
  if (b.email && !EMAIL_RE.test(b.email)) throw new HttpError(400, 'Email không đúng định dạng');
  if (b.nguonKhach && !NGUON.includes(b.nguonKhach)) throw new HttpError(400, 'Nguồn khách không hợp lệ');
  if (!b.dongYLuuThongTin) throw new HttpError(400, 'Chỉ tạo hồ sơ khi khách đồng ý cho studio lưu thông tin cá nhân');
  const [[trung]] = await pool.query(`SELECT IDKhachHang, HoTen FROM KhachHang WHERE SoDienThoai = ?`, [sdt]);
  if (trung) throw new HttpError(409, `Số điện thoại đã có hồ sơ: ${trung.HoTen}`, { idKhachHang: trung.IDKhachHang });
  const [r] = await pool.query(
    `INSERT INTO KhachHang (HoTen, SoDienThoai, Email, NguonKhach, NgayDongY, GhiChu) VALUES (?, ?, ?, ?, NOW(), ?)`,
    [String(b.hoTen).trim(), sdt, b.email || null, b.nguonKhach || null, b.ghiChu || null]
  );
  res.status(201).json({ message: 'Đã tạo hồ sơ khách hàng', idKhachHang: r.insertId });
}));

router.patch('/:id', allow('Sale'), asyncHandler(async (req, res) => {
  const b = req.body;
  const [[kh]] = await pool.query(`SELECT * FROM KhachHang WHERE IDKhachHang = ?`, [req.params.id]);
  if (!kh) throw new HttpError(404, 'Không tìm thấy khách hàng');
  if (b.email && !EMAIL_RE.test(b.email)) throw new HttpError(400, 'Email không đúng định dạng');
  if (b.nguonKhach && !NGUON.includes(b.nguonKhach)) throw new HttpError(400, 'Nguồn khách không hợp lệ');
  await pool.query(`UPDATE KhachHang SET HoTen = ?, Email = ?, NguonKhach = ?, GhiChu = ? WHERE IDKhachHang = ?`, [
    String(b.hoTen ?? kh.HoTen).trim(), b.email ?? kh.Email, b.nguonKhach ?? kh.NguonKhach, b.ghiChu ?? kh.GhiChu, kh.IDKhachHang,
  ]);
  res.json({ message: 'Đã cập nhật hồ sơ khách hàng' });
}));

export default router;
