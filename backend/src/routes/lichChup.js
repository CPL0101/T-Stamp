// Nhiếp ảnh viên: XL14 Lịch chụp của tôi, cập nhật buổi chụp, đề xuất phụ phí; XL15 Tải ảnh gốc lên
import express from 'express';
import path from 'node:path';
import crypto from 'node:crypto';
import { pool, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticate, allow } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils.js';
import { guiThongBao } from '../services/donHang.js';
import { urlTaiLen, urlXem, tonTai, doc, xoa } from '../services/storage.js';
import { xepHangPreview, kiemTraDaChup, keyThumb } from '../services/anh.js';

const router = express.Router();
router.use(authenticate, allow('NhiepAnh'));

const DON_DONG = ['DangIn', 'HoanThanh', 'DaHuy'];

// Buổi chụp mà người đang đăng nhập được phân công (tiền điều kiện của XL14, XL15)
async function buoiCuaToi(conn, idBuoi, idNhanVien, khoa = false) {
  const [[b]] = await conn.query(
    `SELECT b.*, d.MaDonHang, d.TrangThai AS TrangThaiDon, d.IDKhachHang, pc.VaiTroTrongCa
       FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang
       JOIN PhanCongChup pc ON pc.IDBuoiChup = b.IDBuoiChup AND pc.IDNhanVien = ?
      WHERE b.IDBuoiChup = ? ${khoa ? 'FOR UPDATE' : ''}`, [idNhanVien, idBuoi]);
  if (!b) throw new HttpError(404, 'Không tìm thấy buổi chụp được phân công cho bạn');
  return b;
}

async function baoQuanLy(conn, { idDonHang, moc, tieuDe, noiDung }) {
  const [ql] = await conn.query(`SELECT nv.IDNhanVien FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
                                  WHERE nd.VaiTro = 'QuanLy' AND nd.TrangThai = 'HoatDong'`);
  for (const { IDNhanVien } of ql) await guiThongBao(conn, { idNhanVien: IDNhanVien, idDonHang, loai: 'GiaoViec', moc, tieuDe, noiDung });
}

// ---------------------------------------------------------------- XL14: lịch được phân công
router.get('/', asyncHandler(async (req, res) => {
  const tu = req.query.tu || new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const den = req.query.den || new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10);
  const [ds] = await pool.query(
    `SELECT b.*, pc.VaiTroTrongCa, p.TenPhong, d.MaDonHang, d.TrangThai AS TrangThaiDon, d.GhiChu AS GhiChuDon,
            g.TenGoi, g.ThoiLuongPhut, kh.HoTen AS TenKhachHang, kh.SoDienThoai,
            (SELECT GROUP_CONCAT(CONCAT(n.HoTen, IF(x.VaiTroTrongCa = 'ThoChinh', ' (chính)', '')) SEPARATOR ', ')
               FROM PhanCongChup x JOIN NhanVien n ON n.IDNhanVien = x.IDNhanVien WHERE x.IDBuoiChup = b.IDBuoiChup) AS Ekip,
            (SELECT COUNT(*) FROM Anh a WHERE a.IDBuoiChup = b.IDBuoiChup AND a.DaXoaFile = FALSE) AS SoAnh
       FROM BuoiChup b JOIN PhanCongChup pc ON pc.IDBuoiChup = b.IDBuoiChup AND pc.IDNhanVien = ?
       JOIN DonHang d ON d.IDDonHang = b.IDDonHang JOIN GoiDichVu g ON g.IDGoi = d.IDGoi
       JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang LEFT JOIN PhongChup p ON p.IDPhong = b.IDPhong
      WHERE b.TrangThai <> 'Huy' AND d.TrangThai <> 'DaHuy' AND DATE(b.BatDau) BETWEEN ? AND ?
      ORDER BY b.BatDau`, [req.user.idNhanVien, tu, den]);
  const ids = ds.map((b) => b.IDBuoiChup);
  const [pp] = ids.length ? await pool.query(`SELECT * FROM PhuPhi WHERE IDBuoiChup IN (?) ORDER BY IDPhuPhi`, [ids]) : [[]];
  const bayGio = Date.now();
  res.json(ds.map((b) => ({
    ...b,
    phuPhi: pp.filter((p) => p.IDBuoiChup === b.IDBuoiChup),
    coTheBatDau: b.TrangThai === 'DaXepLich' && bayGio >= new Date(b.BatDau).getTime() - 30 * 60000,
  })));
}));

// Cập nhật trạng thái: Đã xếp lịch → Đang chụp (từ 30 phút trước giờ chụp) → Hoàn thành
router.patch('/:id/trang-thai', asyncHandler(async (req, res) => {
  const { trangThai, ghiChuPhatSinh } = req.body;
  if (!['DangChup', 'HoanThanh'].includes(trangThai)) throw new HttpError(400, 'Trạng thái không hợp lệ');
  const b = await withTransaction(async (conn) => {
    const b = await buoiCuaToi(conn, req.params.id, req.user.idNhanVien, true);
    if (b.TrangThaiDon !== 'DaXepLich') throw new HttpError(409, 'Đơn hàng không ở trạng thái "Đã xếp lịch"');
    if (trangThai === 'DangChup') {
      if (b.TrangThai !== 'DaXepLich') throw new HttpError(409, 'Chỉ bắt đầu được buổi chụp đang ở trạng thái "Đã xếp lịch"');
      if (Date.now() < new Date(b.BatDau).getTime() - 30 * 60000) throw new HttpError(409, 'Chỉ được bắt đầu từ 30 phút trước giờ chụp');
    } else if (b.TrangThai !== 'DangChup') {
      throw new HttpError(409, 'Chỉ hoàn thành được buổi chụp đang ở trạng thái "Đang chụp"');
    }
    await conn.query(`UPDATE BuoiChup SET TrangThai = ?, GhiChuPhatSinh = COALESCE(?, GhiChuPhatSinh) WHERE IDBuoiChup = ?`,
      [trangThai, ghiChuPhatSinh?.trim() || null, b.IDBuoiChup]);
    return b;
  });
  let daChup = false;
  if (trangThai === 'HoanThanh') daChup = await kiemTraDaChup(b.IDDonHang, req.user.id);
  res.json({
    message: trangThai === 'DangChup' ? 'Đã bắt đầu buổi chụp' : daChup ? 'Buổi chụp hoàn thành. Đơn chuyển "Đã chụp", khách được mời chọn ảnh.'
      : 'Buổi chụp hoàn thành. Đơn sẽ chuyển "Đã chụp" khi mọi buổi đã hoàn thành và đã tải ảnh.',
    daChup,
  });
}));

router.patch('/:id/ghi-chu', asyncHandler(async (req, res) => {
  const b = await buoiCuaToi(pool, req.params.id, req.user.idNhanVien);
  await pool.query(`UPDATE BuoiChup SET GhiChuPhatSinh = ? WHERE IDBuoiChup = ?`, [req.body.ghiChuPhatSinh?.trim() || null, b.IDBuoiChup]);
  res.json({ message: 'Đã lưu ghi chú phát sinh' });
}));

// Đề xuất phụ phí: bắt buộc có ghi chú phát sinh; chờ Quản lý duyệt (XL25)
router.post('/:id/phu-phi', asyncHandler(async (req, res) => {
  const lyDo = req.body.lyDo?.trim();
  const soTien = Number(req.body.soTien);
  if (!lyDo) throw new HttpError(400, 'Vui lòng nhập lý do phụ phí');
  if (!Number.isInteger(soTien) || soTien <= 0) throw new HttpError(400, 'Số tiền phụ phí phải là số nguyên dương');
  await withTransaction(async (conn) => {
    const b = await buoiCuaToi(conn, req.params.id, req.user.idNhanVien, true);
    if (DON_DONG.includes(b.TrangThaiDon)) throw new HttpError(409, 'Đơn đã tất toán hoặc đã đóng, không thêm phụ phí được');
    const ghiChu = req.body.ghiChuPhatSinh?.trim() || b.GhiChuPhatSinh;
    if (!ghiChu) throw new HttpError(400, 'Có phát sinh thì bắt buộc ghi "Ghi chú phát sinh" của buổi chụp');
    await conn.query(`UPDATE BuoiChup SET GhiChuPhatSinh = ? WHERE IDBuoiChup = ?`, [ghiChu, b.IDBuoiChup]);
    const [r] = await conn.query(`INSERT INTO PhuPhi (IDDonHang, IDBuoiChup, LyDo, SoTien) VALUES (?, ?, ?, ?)`, [b.IDDonHang, b.IDBuoiChup, lyDo, soTien]);
    await baoQuanLy(conn, {
      idDonHang: b.IDDonHang, moc: `PP${r.insertId}`, tieuDe: `Phụ phí chờ duyệt – đơn ${b.MaDonHang}`,
      noiDung: `${req.user.hoTen} đề xuất ${soTien.toLocaleString('vi-VN')} ₫: ${lyDo}`,
    });
  });
  res.status(201).json({ message: 'Đã gửi đề xuất phụ phí, chờ Quản lý duyệt' });
}));

// ---------------------------------------------------------------- XL15: tải ảnh lên
const laJpeg = (ten, loai) => /\.jpe?g$/i.test(ten) && (!loai || loai === 'image/jpeg');

function kiemTraCoTheTaiLen(b) {
  if (!['DangChup', 'HoanThanh'].includes(b.TrangThai)) throw new HttpError(409, 'Chỉ tải ảnh lên khi buổi chụp ở trạng thái "Đang chụp" hoặc "Hoàn thành"');
  if (b.TrangThaiDon !== 'DaXepLich') throw new HttpError(409, 'Đơn đã sang bước chọn ảnh, không tải thêm ảnh được');
}

router.get('/:id/anh', asyncHandler(async (req, res) => {
  const b = await buoiCuaToi(pool, req.params.id, req.user.idNhanVien);
  const [anh] = await pool.query(
    `SELECT a.IDAnh, a.TenFile, a.FilePreviewKey, a.FileGocKey, a.NgayUpload, n.HoTen AS NguoiTai
       FROM Anh a JOIN NhanVien n ON n.IDNhanVien = a.IDNguoiUpload
      WHERE a.IDBuoiChup = ? AND a.DaXoaFile = FALSE ORDER BY a.TenFile`, [b.IDBuoiChup]);
  res.json({
    buoi: { IDBuoiChup: b.IDBuoiChup, TrangThai: b.TrangThai, MaDonHang: b.MaDonHang, TrangThaiDon: b.TrangThaiDon, BatDau: b.BatDau },
    anh: anh.map((a) => ({
      IDAnh: a.IDAnh, TenFile: a.TenFile, NgayUpload: a.NgayUpload, NguoiTai: a.NguoiTai,
      dangXuLy: !a.FilePreviewKey,
      thumb: urlXem(keyThumb(a.FilePreviewKey)), preview: urlXem(a.FilePreviewKey),
      goc: urlXem(a.FileGocKey, 15, a.TenFile),
    })),
    coTheTaiLen: ['DangChup', 'HoanThanh'].includes(b.TrangThai) && b.TrangThaiDon === 'DaXepLich',
  });
}));

// Bước 1: cấp đường dẫn tải lên có thời hạn cho từng file (bỏ qua file trùng tên, sai định dạng, quá dung lượng)
router.post('/:id/anh/xin-url', asyncHandler(async (req, res) => {
  const files = Array.isArray(req.body.files) ? req.body.files.slice(0, 200) : [];
  if (!files.length) throw new HttpError(400, 'Chưa chọn file nào');
  const b = await buoiCuaToi(pool, req.params.id, req.user.idNhanVien);
  kiemTraCoTheTaiLen(b);
  const [daCo] = await pool.query(`SELECT TenFile FROM Anh WHERE IDBuoiChup = ? AND DaXoaFile = FALSE`, [b.IDBuoiChup]);
  const tenDaCo = new Set(daCo.map((a) => a.TenFile.toLowerCase()));
  const toiDa = config.storage.dungLuongToiDaMB * 1024 * 1024;
  const ketQua = files.map((f) => {
    const ten = path.basename(String(f.ten || ''));
    if (!laJpeg(ten, f.loai)) return { ten, trangThai: 'loi', lyDo: 'Chỉ nhận ảnh JPEG (.jpg, .jpeg)' };
    if (Number(f.kichThuoc) > toiDa) return { ten, trangThai: 'loi', lyDo: `Vượt quá ${config.storage.dungLuongToiDaMB} MB` };
    if (tenDaCo.has(ten.toLowerCase())) return { ten, trangThai: 'trung', lyDo: 'Trùng tên với ảnh đã có trong buổi chụp' };
    tenDaCo.add(ten.toLowerCase());
    const key = `don/${b.IDDonHang}/buoi/${b.IDBuoiChup}/goc/${crypto.randomUUID()}.jpg`;
    return { ten, trangThai: 'ok', key, uploadUrl: urlTaiLen(key) };
  });
  res.json({ ketQua });
}));

// Bước 2: xác nhận file đã tải lên xong → kiểm tra định dạng, tạo bản ghi Anh, xếp hàng tạo preview
router.post('/:id/anh/xac-nhan', asyncHandler(async (req, res) => {
  const ten = path.basename(String(req.body.ten || ''));
  const key = String(req.body.key || '');
  const r = await withTransaction(async (conn) => {
    const b = await buoiCuaToi(conn, req.params.id, req.user.idNhanVien, true);
    kiemTraCoTheTaiLen(b);
    if (!key.startsWith(`don/${b.IDDonHang}/buoi/${b.IDBuoiChup}/goc/`) || !laJpeg(ten)) throw new HttpError(400, 'Thông tin file không hợp lệ');
    if (!(await tonTai(key))) throw new HttpError(400, 'File chưa được tải lên');
    const dau = (await doc(key)).subarray(0, 3);
    if (!(dau[0] === 0xff && dau[1] === 0xd8 && dau[2] === 0xff)) {
      await xoa(key);
      throw new HttpError(400, `"${ten}" không phải ảnh JPEG hợp lệ`);
    }
    const [[trung]] = await conn.query(`SELECT IDAnh FROM Anh WHERE IDBuoiChup = ? AND TenFile = ? AND DaXoaFile = FALSE`, [b.IDBuoiChup, ten]);
    if (trung) { await xoa(key); throw new HttpError(409, `"${ten}" trùng tên với ảnh đã có`); }
    const [ins] = await conn.query(`INSERT INTO Anh (IDBuoiChup, TenFile, FileGocKey, IDNguoiUpload) VALUES (?, ?, ?, ?)`,
      [b.IDBuoiChup, ten, key, req.user.idNhanVien]);
    return ins.insertId;
  });
  xepHangPreview(r);
  res.status(201).json({ idAnh: r, message: 'Đã lưu ảnh, đang tạo bản preview' });
}));

// Xóa ảnh tải nhầm (chỉ khi đơn chưa sang bước chọn ảnh)
router.delete('/:id/anh/:idAnh', asyncHandler(async (req, res) => {
  const a = await withTransaction(async (conn) => {
    const b = await buoiCuaToi(conn, req.params.id, req.user.idNhanVien, true);
    kiemTraCoTheTaiLen(b);
    const [[a]] = await conn.query(`SELECT * FROM Anh WHERE IDAnh = ? AND IDBuoiChup = ? AND DaXoaFile = FALSE`, [req.params.idAnh, b.IDBuoiChup]);
    if (!a) throw new HttpError(404, 'Không tìm thấy ảnh');
    await conn.query(`DELETE FROM Anh WHERE IDAnh = ?`, [a.IDAnh]);
    return a;
  });
  await Promise.all([xoa(a.FileGocKey), xoa(a.FilePreviewKey), xoa(keyThumb(a.FilePreviewKey))]);
  res.json({ message: `Đã xóa ${a.TenFile}` });
}));

export default router;
