// XL06 Đặt lịch + giữ chỗ 30 phút (khách tự đặt hoặc Sale tạo hộ); XL02/XL03 Xem đơn và tiến độ
import { Router } from 'express';
import crypto from 'node:crypto';
import { pool, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticate, allow } from '../middleware/auth.js';
import { HttpError, asyncHandler } from '../utils.js';
import { chiTietDon, kiemTraQuyenXemDon, taoMaDonHang, guiThongBao, tienCoc } from '../services/donHang.js';
import { kiemTraKhungGio, conCongSuat, khoaLich, toSql, pad, gioDong } from '../services/lich.js';

const router = Router();
router.use(authenticate);
const PHUT_GIU_CHO = 30;

// ---------------------------------------------------------------- Lịch trống theo ngày
// Trả về các khung giờ bắt đầu (mỗi 30 phút) và còn trống hay không, theo gói đã chọn
router.get('/lich-trong', asyncHandler(async (req, res) => {
  const { ngay, idGoi } = req.query;
  const trongStudio = req.query.ngoaiCanh !== '1';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay || '')) throw new HttpError(400, 'Ngày không hợp lệ');
  const [[goi]] = await pool.query(`SELECT * FROM GoiDichVu WHERE IDGoi = ?`, [idGoi]);
  if (!goi) throw new HttpError(404, 'Không tìm thấy gói');
  const slots = [];
  for (let phut = config.gioMoCua * 60; phut + goi.ThoiLuongPhut <= gioDong(!trongStudio) * 60; phut += 30) {
    const batDau = new Date(`${ngay}T${pad(Math.floor(phut / 60))}:${pad(phut % 60)}:00`);
    const gio = `${pad(Math.floor(phut / 60))}:${pad(phut % 60)}`;
    if (batDau.getTime() < Date.now() + 24 * 3600000) { slots.push({ gio, trong: false, lyDo: 'Phải đặt trước ít nhất 24 giờ' }); continue; }
    const ketThuc = new Date(batDau.getTime() + goi.ThoiLuongPhut * 60000);
    const cs = await conCongSuat(pool, batDau, ketThuc, trongStudio);
    slots.push({ gio, trong: cs.ok, lyDo: cs.ok ? null : cs.conTho <= 0 ? 'Hết nhiếp ảnh viên' : 'Hết phòng chụp' });
  }
  res.json({ thoiLuongPhut: goi.ThoiLuongPhut, slots });
}));

// ---------------------------------------------------------------- Tạo đơn (đặt lịch + giữ chỗ)
router.post('/', allow('KhachHang', 'Sale'), asyncHandler(async (req, res) => {
  const b = req.body;
  const laNhanVien = req.user.vaiTro !== 'KhachHang';
  const idKhachHang = laNhanVien ? Number(b.idKhachHang) : req.user.idKhachHang;
  if (!idKhachHang) throw new HttpError(400, 'Vui lòng chọn khách hàng');
  const [[kh]] = await pool.query(`SELECT * FROM KhachHang WHERE IDKhachHang = ?`, [idKhachHang]);
  if (!kh) throw new HttpError(404, 'Không tìm thấy khách hàng');
  const [[goi]] = await pool.query(`SELECT * FROM GoiDichVu WHERE IDGoi = ? AND TrangThai = 'HoatDong'`, [b.idGoi]);
  if (!goi) throw new HttpError(400, 'Gói chụp không tồn tại hoặc đã ngừng bán');
  const buoi = Array.isArray(b.buoi) ? b.buoi : [];
  if (buoi.length !== goi.SoBuoiChup) throw new HttpError(400, `Gói "${goi.TenGoi}" có ${goi.SoBuoiChup} buổi chụp, vui lòng chọn lịch cho đủ ${goi.SoBuoiChup} buổi`);

  // Kiểm tra từng buổi: giờ hoạt động, ≥ 24 giờ, không trùng nhau trong cùng đơn
  const dsBuoi = buoi.map((x, i) => {
    const batDau = new Date(x.batDau);
    const ketThuc = kiemTraKhungGio(batDau, goi.ThoiLuongPhut, { ngoaiCanh: !!x.ngoaiCanh });
    const diaDiem = x.ngoaiCanh ? String(x.diaDiem || '').trim() : null;
    if (x.ngoaiCanh && !diaDiem) throw new HttpError(400, `Buổi ${i + 1}: vui lòng nhập địa điểm chụp ngoại cảnh`);
    return { batDau, ketThuc, diaDiem };
  });
  dsBuoi.sort((a, c) => a.batDau - c.batDau);
  for (let i = 1; i < dsBuoi.length; i++) {
    if (dsBuoi[i].batDau < dsBuoi[i - 1].ketThuc) throw new HttpError(400, 'Các buổi chụp của cùng một đơn không được trùng giờ nhau');
  }

  // Dịch vụ phụ trợ: lưu đơn giá tại thời điểm đặt
  const phuTro = [];
  for (const p of Array.isArray(b.phuTro) ? b.phuTro : []) {
    const soLuong = Number(p.soLuong);
    if (!soLuong) continue;
    if (!(Number.isInteger(soLuong) && soLuong > 0)) throw new HttpError(400, 'Số lượng dịch vụ phụ trợ phải là số nguyên dương');
    const [[dv]] = await pool.query(`SELECT * FROM DichVuPhuTro WHERE IDDichVuPT = ? AND TrangThai = 'HoatDong'`, [p.id]);
    if (!dv) throw new HttpError(400, 'Dịch vụ phụ trợ không tồn tại');
    phuTro.push({ id: dv.IDDichVuPT, soLuong, donGia: dv.DonGia });
  }

  const idDonHang = await withTransaction(async (conn) => {
    await khoaLich(conn); // kiểm tra và lưu trong một transaction để hai khách không đặt trùng cùng lúc
    const maDon = await taoMaDonHang(conn);
    const maMoi = goi.LoaiGoi === 'KyYeuTapThe' ? crypto.randomBytes(4).toString('hex').toUpperCase() : null;
    const [r] = await conn.query(
      `INSERT INTO DonHang (MaDonHang, MaMoi, IDKhachHang, IDGoi, IDNhanVienTao, GiaGoi, TrangThai, HanGiuCho, ChoPhepPortfolio, GhiChu)
       VALUES (?, ?, ?, ?, ?, ?, 'ChoCoc', DATE_ADD(NOW(), INTERVAL ? MINUTE), ?, ?)`,
      [maDon, maMoi, idKhachHang, goi.IDGoi, laNhanVien ? req.user.idNhanVien : null, goi.GiaTien, PHUT_GIU_CHO, !!b.choPhepPortfolio, b.ghiChu || null]
    );
    const id = r.insertId;
    for (const [i, x] of dsBuoi.entries()) {
      const cs = await conCongSuat(conn, x.batDau, x.ketThuc, !x.diaDiem);
      if (!cs.ok) {
        throw new HttpError(409, `Khung giờ buổi ${i + 1} (${x.batDau.toLocaleString('vi-VN')}) vừa hết ${cs.conTho <= 0 ? 'nhiếp ảnh viên' : 'phòng chụp'}. Vui lòng chọn giờ khác.`);
      }
      await conn.query(
        `INSERT INTO BuoiChup (IDDonHang, DiaDiem, BatDau, KetThuc, TrangThai) VALUES (?, ?, ?, ?, 'ChoXepLich')`,
        [id, x.diaDiem, toSql(x.batDau), toSql(x.ketThuc)]
      );
    }
    for (const p of phuTro) {
      await conn.query(`INSERT INTO ChiTietPhuTro (IDDonHang, IDDichVuPT, SoLuong, DonGia) VALUES (?, ?, ?, ?)`, [id, p.id, p.soLuong, p.donGia]);
    }
    if (maMoi) await conn.query(`INSERT INTO ThanhVienDonHang (IDDonHang, IDKhachHang, LaDaiDien) VALUES (?, ?, TRUE)`, [id, idKhachHang]);
    await conn.query(`INSERT INTO LichSuTrangThai (IDDonHang, TrangThaiCu, TrangThaiMoi, IDNguoiThucHien) VALUES (?, NULL, 'ChoCoc', ?)`, [id, req.user.id]);
    const coc = await tienCoc(conn, id);
    await guiThongBao(conn, {
      idKhachHang, idDonHang: id, loai: 'DoiTrangThai', moc: `${id}:ChoCoc`,
      tieuDe: `Đã giữ chỗ đơn ${maDon}`,
      noiDung: `Lịch của bạn được giữ trong ${PHUT_GIU_CHO} phút. Vui lòng đặt cọc ${coc.toLocaleString('vi-VN')} ₫ để xác nhận lịch.`,
    });
    return id;
  });
  res.status(201).json({ message: `Đã giữ chỗ ${PHUT_GIU_CHO} phút. Vui lòng đặt cọc để xác nhận lịch.`, idDonHang });
}));

// ---------------------------------------------------------------- Danh sách đơn
router.get('/', asyncHandler(async (req, res) => {
  const u = req.user;
  const where = [];
  const params = [];
  if (u.vaiTro === 'KhachHang') {
    where.push('(d.IDKhachHang = ? OR EXISTS (SELECT 1 FROM ThanhVienDonHang t WHERE t.IDDonHang = d.IDDonHang AND t.IDKhachHang = ?))');
    params.push(u.idKhachHang, u.idKhachHang);
  } else if (!['Sale', 'QuanLy'].includes(u.vaiTro)) {
    throw new HttpError(403, 'Bạn không có quyền xem danh sách đơn hàng');
  }
  // "DaTatToan" không phải trạng thái đơn: là đơn Chờ tất toán đã thu đủ, đang chờ hậu kỳ xuất file
  if (req.query.trangThai === 'DaTatToan') where.push(`d.TrangThai = 'ChoTatToan' AND v.TienConLai <= 0`);
  else if (req.query.trangThai === 'ChoTatToan') where.push(`d.TrangThai = 'ChoTatToan' AND v.TienConLai > 0`);
  else if (req.query.trangThai) { where.push('d.TrangThai = ?'); params.push(req.query.trangThai); }
  if (req.query.q) {
    where.push('(d.MaDonHang LIKE ? OR kh.HoTen LIKE ? OR kh.SoDienThoai LIKE ?)');
    const q = `%${req.query.q}%`; params.push(q, q, q);
  }
  const [rows] = await pool.query(
    `SELECT d.IDDonHang, d.MaDonHang, d.TrangThai, d.HinhThucNhan, d.NgayTao, d.HanGiuCho, g.TenGoi, g.LoaiGoi,
            kh.HoTen AS TenKhachHang, kh.SoDienThoai, v.TongGiaTri, v.DaThanhToan, v.TienConLai,
            (SELECT MIN(b.BatDau) FROM BuoiChup b WHERE b.IDDonHang = d.IDDonHang AND b.TrangThai <> 'Huy') AS NgayChup
       FROM DonHang d JOIN GoiDichVu g ON g.IDGoi = d.IDGoi JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
       JOIN V_CongNoDonHang v ON v.IDDonHang = d.IDDonHang
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY d.NgayTao DESC LIMIT 300`, params
  );
  res.json(rows);
}));

router.get('/:id', asyncHandler(async (req, res) => {
  await kiemTraQuyenXemDon(req.user, req.params.id);
  if (!['KhachHang', 'Sale', 'QuanLy'].includes(req.user.vaiTro)) throw new HttpError(403, 'Bạn không có quyền xem đơn hàng');
  res.json(await chiTietDon(req.params.id));
}));

export default router;
