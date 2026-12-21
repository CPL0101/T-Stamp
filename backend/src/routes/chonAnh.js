// XL16 – Chọn ảnh, chốt và mở lại danh sách
import express from 'express';
import { pool, withTransaction } from '../db.js';
import { authenticate, allow } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils.js';
import { doiTrangThai, guiThongBao, kiemTraQuyenXemDon } from '../services/donHang.js';
import { urlXem } from '../services/storage.js';
import { keyThumb, sauKhiChot } from '../services/anh.js';

const router = express.Router();
router.use(authenticate);

// Phiên chọn ảnh của chính khách đang đăng nhập (khóa dòng khi cần ghi)
async function phienCuaToi(conn, idPhien, user, khoa = false) {
  const [[p]] = await conn.query(
    `SELECT p.*, d.TrangThai AS TrangThaiDon, d.MaDonHang FROM PhienChonAnh p JOIN DonHang d ON d.IDDonHang = p.IDDonHang
      WHERE p.IDPhienChon = ? ${khoa ? 'FOR UPDATE' : ''}`, [idPhien]);
  if (!p || p.IDKhachHang !== user.idKhachHang) throw new HttpError(404, 'Không tìm thấy phiên chọn ảnh của bạn');
  return p;
}
function choPhepSua(p) {
  if (p.TrangThai === 'DaChot') throw new HttpError(409, 'Danh sách đã chốt. Muốn thay đổi, vui lòng đề nghị studio mở lại.');
  if (p.TrangThaiDon !== 'DaChup') throw new HttpError(409, 'Đơn không ở bước chọn ảnh');
}
const demDaChon = async (conn, idPhien) => Number((await conn.query(`SELECT COUNT(*) AS n FROM ChiTietChonAnh WHERE IDPhienChon = ?`, [idPhien]))[0][0].n);

// ---------------------------------------------------------------- Khách hàng
router.get('/don/:idDon', allow('KhachHang'), asyncHandler(async (req, res) => {
  await kiemTraQuyenXemDon(req.user, req.params.idDon);
  const [[don]] = await pool.query(
    `SELECT d.IDDonHang, d.MaDonHang, d.TrangThai, g.TenGoi FROM DonHang d JOIN GoiDichVu g ON g.IDGoi = d.IDGoi WHERE d.IDDonHang = ?`, [req.params.idDon]);
  const [[phien]] = await pool.query(`SELECT * FROM PhienChonAnh WHERE IDDonHang = ? AND IDKhachHang = ?`, [don.IDDonHang, req.user.idKhachHang]);
  if (!phien) throw new HttpError(409, 'Ảnh của đơn chưa sẵn sàng để chọn');
  // Chỉ ảnh đã có preview mới hiển thị; khách chỉ nhận đường dẫn bản preview có watermark, không bao giờ nhận ảnh gốc
  const [anh] = await pool.query(
    `SELECT a.IDAnh, a.TenFile, a.FilePreviewKey, b.BatDau, c.GhiChu, (c.IDAnh IS NOT NULL) AS DaChon
       FROM Anh a JOIN BuoiChup b ON b.IDBuoiChup = a.IDBuoiChup
       LEFT JOIN ChiTietChonAnh c ON c.IDAnh = a.IDAnh AND c.IDPhienChon = ?
      WHERE b.IDDonHang = ? AND a.DaXoaFile = FALSE AND a.FilePreviewKey IS NOT NULL
      ORDER BY b.BatDau, a.TenFile`, [phien.IDPhienChon, don.IDDonHang]);
  res.json({
    don, phien,
    daChon: anh.filter((a) => a.DaChon).length,
    anh: anh.map((a) => ({
      IDAnh: a.IDAnh, TenFile: a.TenFile, BatDau: a.BatDau, DaChon: !!a.DaChon, GhiChu: a.GhiChu,
      thumb: urlXem(keyThumb(a.FilePreviewKey)), preview: urlXem(a.FilePreviewKey),
    })),
  });
}));

// Chọn ảnh (hoặc cập nhật ghi chú của ảnh đã chọn)
router.post('/phien/:id/chon', allow('KhachHang'), asyncHandler(async (req, res) => {
  const idAnh = Number(req.body.idAnh);
  const ghiChu = req.body.ghiChu?.trim().slice(0, 255) || null;
  const r = await withTransaction(async (conn) => {
    const p = await phienCuaToi(conn, req.params.id, req.user, true);
    choPhepSua(p);
    const [[a]] = await conn.query(
      `SELECT a.IDAnh FROM Anh a JOIN BuoiChup b ON b.IDBuoiChup = a.IDBuoiChup
        WHERE a.IDAnh = ? AND b.IDDonHang = ? AND a.DaXoaFile = FALSE AND a.FilePreviewKey IS NOT NULL`, [idAnh, p.IDDonHang]);
    if (!a) throw new HttpError(404, 'Ảnh không thuộc đơn hàng này');
    const [[co]] = await conn.query(`SELECT 1 FROM ChiTietChonAnh WHERE IDPhienChon = ? AND IDAnh = ?`, [p.IDPhienChon, idAnh]);
    if (co) {
      await conn.query(`UPDATE ChiTietChonAnh SET GhiChu = ? WHERE IDPhienChon = ? AND IDAnh = ?`, [ghiChu, p.IDPhienChon, idAnh]);
    } else {
      const n = await demDaChon(conn, p.IDPhienChon);
      if (n >= p.SoAnhDuocChon) {
        throw new HttpError(409, `Bạn đã chọn đủ ${p.SoAnhDuocChon} ảnh theo hạn mức. Bỏ chọn ảnh khác hoặc liên hệ studio để mua thêm ảnh.`, { hetHanMuc: true });
      }
      await conn.query(`INSERT INTO ChiTietChonAnh (IDPhienChon, IDAnh, GhiChu) VALUES (?, ?, ?)`, [p.IDPhienChon, idAnh, ghiChu]);
    }
    return { daChon: await demDaChon(conn, p.IDPhienChon), hanMuc: p.SoAnhDuocChon };
  });
  res.json(r);
}));

router.delete('/phien/:id/chon/:idAnh', allow('KhachHang'), asyncHandler(async (req, res) => {
  const r = await withTransaction(async (conn) => {
    const p = await phienCuaToi(conn, req.params.id, req.user, true);
    choPhepSua(p);
    await conn.query(`DELETE FROM ChiTietChonAnh WHERE IDPhienChon = ? AND IDAnh = ?`, [p.IDPhienChon, req.params.idAnh]);
    return { daChon: await demDaChon(conn, p.IDPhienChon), hanMuc: p.SoAnhDuocChon };
  });
  res.json(r);
}));

router.post('/phien/:id/chot', allow('KhachHang'), asyncHandler(async (req, res) => {
  const r = await withTransaction(async (conn) => {
    const p = await phienCuaToi(conn, req.params.id, req.user, true);
    choPhepSua(p);
    const n = await demDaChon(conn, p.IDPhienChon);
    if (n === 0) throw new HttpError(400, 'Bạn chưa chọn ảnh nào');
    await conn.query(`UPDATE PhienChonAnh SET TrangThai = 'DaChot', ThoiGianChot = NOW() WHERE IDPhienChon = ?`, [p.IDPhienChon]);
    const sangHauKy = await sauKhiChot(conn, p.IDDonHang, req.user.id);
    return { n, sangHauKy };
  });
  res.json({
    message: r.sangHauKy ? `Đã chốt ${r.n} ảnh. Studio bắt đầu chỉnh sửa và dàn trang album.`
      : `Đã chốt ${r.n} ảnh. Đơn sẽ sang hậu kỳ khi mọi thành viên đã chốt danh sách.`,
    ...r,
  });
}));

// ---------------------------------------------------------------- Quản lý: mở lại phiên đã chốt
router.get('/phien', allow('QuanLy'), asyncHandler(async (_req, res) => {
  const [ds] = await pool.query(
    `SELECT p.*, d.MaDonHang, d.TrangThai AS TrangThaiDon, kh.HoTen, kh.SoDienThoai,
            (SELECT COUNT(*) FROM ChiTietChonAnh c WHERE c.IDPhienChon = p.IDPhienChon) AS SoDaChon,
            (SELECT COUNT(*) FROM PhienBanNhap v JOIN Album al ON al.IDAlbum = v.IDAlbum WHERE al.IDDonHang = p.IDDonHang) AS SoBanNhap
       FROM PhienChonAnh p JOIN DonHang d ON d.IDDonHang = p.IDDonHang JOIN KhachHang kh ON kh.IDKhachHang = p.IDKhachHang
      WHERE d.TrangThai IN ('DaChup', 'DangHauKy', 'ChoDuyetLayout')
      ORDER BY p.TrangThai = 'DaChot' DESC, p.ThoiGianChot DESC`);
  res.json(ds.map((p) => ({ ...p, coTheMoLai: p.TrangThai === 'DaChot' && Number(p.SoBanNhap) === 0 })));
}));

router.post('/phien/:id/mo-lai', allow('QuanLy'), asyncHandler(async (req, res) => {
  const lyDo = req.body.lyDo?.trim();
  if (!lyDo) throw new HttpError(400, 'Bắt buộc ghi lý do mở lại');
  await withTransaction(async (conn) => {
    const [[p]] = await conn.query(
      `SELECT p.*, d.MaDonHang, d.TrangThai AS TrangThaiDon FROM PhienChonAnh p JOIN DonHang d ON d.IDDonHang = p.IDDonHang
        WHERE p.IDPhienChon = ? FOR UPDATE`, [req.params.id]);
    if (!p) throw new HttpError(404, 'Không tìm thấy phiên chọn ảnh');
    if (p.TrangThai !== 'DaChot') throw new HttpError(409, 'Chỉ mở lại được phiên đã chốt');
    const [[nhap]] = await conn.query(
      `SELECT COUNT(*) AS n FROM PhienBanNhap v JOIN Album al ON al.IDAlbum = v.IDAlbum WHERE al.IDDonHang = ?`, [p.IDDonHang]);
    if (nhap.n > 0) throw new HttpError(409, 'Không mở lại được: hậu kỳ đã tải bản nháp album theo danh sách cũ');
    await conn.query(`UPDATE PhienChonAnh SET TrangThai = 'MoLai', LyDoMoLai = ? WHERE IDPhienChon = ?`, [lyDo, p.IDPhienChon]);
    if (p.TrangThaiDon === 'DangHauKy') await doiTrangThai(conn, p.IDDonHang, 'DaChup', req.user.id, { tuTrangThai: ['DangHauKy'] });
    await guiThongBao(conn, {
      idKhachHang: p.IDKhachHang, idDonHang: p.IDDonHang, loai: 'NhacChonAnh', moc: `${p.IDDonHang}:molai:${Date.now() % 1e9}`,
      tieuDe: `Danh sách ảnh đơn ${p.MaDonHang} đã được mở lại`,
      noiDung: `Studio đã mở lại danh sách để bạn chọn lại (lý do: ${lyDo}). Vui lòng chốt lại khi xong.`,
    });
  });
  res.json({ message: 'Đã mở lại phiên chọn ảnh và báo khách chọn lại' });
}));

export default router;
