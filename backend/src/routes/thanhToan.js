// XL07 Thanh toán qua cổng (cọc / phần còn lại) + IPN; XL08 Thu tiền tại quầy, phiếu thu; XL04 công nợ
import { Router } from 'express';
import crypto from 'node:crypto';
import { pool, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticate, allow } from '../middleware/auth.js';
import { HttpError, asyncHandler } from '../utils.js';
import { congNo, tienCoc, doiTrangThai, guiThongBao, kiemTraQuyenXemDon } from '../services/donHang.js';

const router = Router();

// Chữ ký HMAC-SHA256 giữa cổng thanh toán và hệ thống (giống cơ chế của VNPay/MoMo/PayOS)
export const kyDuLieu = (data) =>
  crypto.createHmac('sha256', config.gatewaySecret)
    .update(`${data.maGiaoDich}|${data.soTien}|${data.ketQua}|${data.thoiGian}`)
    .digest('hex');

// Sau khi một khoản thu thành công: cập nhật trạng thái đơn theo nghiệp vụ
async function sauKhiThuTien(conn, idDonHang, idNguoiThucHien) {
  const [[dh]] = await conn.query(`SELECT TrangThai FROM DonHang WHERE IDDonHang = ?`, [idDonHang]);
  const tien = await congNo(conn, idDonHang);
  // Đủ tiền cọc => Đã cọc (lịch được xác nhận, chờ Quản lý xếp lịch)
  if (dh.TrangThai === 'ChoCoc' && tien.daThanhToan >= (await tienCoc(conn, idDonHang))) {
    await doiTrangThai(conn, idDonHang, 'DaCoc', idNguoiThucHien);
    await conn.query(`UPDATE DonHang SET HanGiuCho = NULL WHERE IDDonHang = ?`, [idDonHang]);
  }
  // Đã tất toán => báo hậu kỳ xuất file in (XL19)
  if (dh.TrangThai === 'ChoTatToan' && tien.conLai <= 0) {
    const [al] = await conn.query(`SELECT a.IDNhanVienHauKy, d.MaDonHang FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang
                                    WHERE a.IDDonHang = ? AND a.TrangThai = 'DaDuyet' AND a.IDNhanVienHauKy IS NOT NULL`, [idDonHang]);
    for (const a of al) {
      await guiThongBao(conn, { idNhanVien: a.IDNhanVienHauKy, idDonHang, loai: 'GiaoViec', moc: `XF${idDonHang}:${a.IDNhanVienHauKy}`,
        tieuDe: `Đơn ${a.MaDonHang} đã tất toán – xuất file in`, noiDung: 'Khách đã thanh toán đủ. Vui lòng xuất file in và ảnh thành phẩm.' });
    }
  }
  return tien;
}

// ---------------------------------------------------------------- Khách tạo giao dịch qua cổng
router.post('/don/:id/tao-giao-dich', authenticate, allow('KhachHang'), asyncHandler(async (req, res) => {
  const dh = await kiemTraQuyenXemDon(req.user, req.params.id);
  if (dh.IDKhachHang !== req.user.idKhachHang) throw new HttpError(403, 'Chỉ người đứng tên đơn được thanh toán');
  const [[don]] = await pool.query(`SELECT * FROM DonHang WHERE IDDonHang = ?`, [dh.IDDonHang]);
  const tien = await congNo(null, don.IDDonHang);
  let loai; let soTien;
  if (don.TrangThai === 'ChoCoc') {
    if (new Date(don.HanGiuCho) <= new Date()) throw new HttpError(409, 'Đơn đã quá hạn giữ chỗ, vui lòng đặt lịch lại');
    loai = 'Coc';
    soTien = (await tienCoc(pool, don.IDDonHang)) - tien.daThanhToan;
  } else if (don.TrangThai === 'ChoTatToan') {
    loai = 'ConLai';
    soTien = tien.conLai;
  } else {
    throw new HttpError(409, 'Đơn hiện không có khoản cần thanh toán trực tuyến');
  }
  if (soTien <= 0) throw new HttpError(409, 'Đơn không còn khoản cần thanh toán');
  const ma = `TS${Date.now()}${crypto.randomInt(100, 999)}`;
  await pool.query(
    `INSERT INTO ThanhToan (IDDonHang, LoaiThanhToan, SoTien, PhuongThuc, MaGiaoDichCong, TrangThai) VALUES (?, ?, ?, 'CongThanhToan', ?, 'ChoXuLy')`,
    [don.IDDonHang, loai, soTien, ma]
  );
  res.status(201).json({ maGiaoDich: ma, soTien, loai, url: `/cong-thanh-toan?ma=${ma}` });
}));

// ---------------------------------------------------------------- IPN: cổng gọi về báo kết quả
// Chỉ ghi nhận khi chữ ký đúng; gọi lại nhiều lần không ghi trùng (MaGiaoDichCong UNIQUE + kiểm tra trạng thái)
router.post('/ipn', asyncHandler(async (req, res) => {
  const d = req.body || {};
  const chuKy = kyDuLieu(d);
  if (!d.chuKy || d.chuKy.length !== chuKy.length || !crypto.timingSafeEqual(Buffer.from(d.chuKy), Buffer.from(chuKy))) {
    return res.json({ RspCode: '97', Message: 'Sai chữ ký' });
  }
  const kq = await withTransaction(async (conn) => {
    const [[gd]] = await conn.query(`SELECT * FROM ThanhToan WHERE MaGiaoDichCong = ? FOR UPDATE`, [d.maGiaoDich]);
    if (!gd) return { RspCode: '01', Message: 'Không tìm thấy giao dịch' };
    if (gd.TrangThai !== 'ChoXuLy') return { RspCode: '02', Message: 'Giao dịch đã được ghi nhận trước đó' };
    if (Number(gd.SoTien) !== Number(d.soTien)) return { RspCode: '04', Message: 'Sai số tiền' };
    if (d.ketQua !== '00') {
      await conn.query(`UPDATE ThanhToan SET TrangThai = 'ThatBai' WHERE IDThanhToan = ?`, [gd.IDThanhToan]);
      return { RspCode: '00', Message: 'Đã ghi nhận giao dịch thất bại' };
    }
    const [[dh]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [gd.IDDonHang]);
    if (dh.TrangThai === 'DaHuy') {
      await conn.query(`UPDATE ThanhToan SET TrangThai = 'ThatBai' WHERE IDThanhToan = ?`, [gd.IDThanhToan]);
      return { RspCode: '05', Message: 'Đơn đã bị hủy (quá hạn giữ chỗ), cổng hoàn tiền cho khách' };
    }
    await conn.query(`UPDATE ThanhToan SET TrangThai = 'ThanhCong', ThoiGian = NOW() WHERE IDThanhToan = ?`, [gd.IDThanhToan]);
    await guiThongBao(conn, {
      idKhachHang: dh.IDKhachHang, idDonHang: dh.IDDonHang, loai: 'XacNhanThanhToan', moc: `TT${gd.IDThanhToan}`,
      tieuDe: `Thanh toán thành công ${Number(gd.SoTien).toLocaleString('vi-VN')} ₫`,
      noiDung: `Đơn ${dh.MaDonHang} đã nhận ${Number(gd.SoTien).toLocaleString('vi-VN')} ₫ qua cổng thanh toán (mã ${gd.MaGiaoDichCong}).`,
    });
    await sauKhiThuTien(conn, dh.IDDonHang, null);
    return { RspCode: '00', Message: 'Xác nhận thành công', idThanhToan: gd.IDThanhToan };
  });
  res.json(kq);
}));

// ---------------------------------------------------------------- XL08 Sale thu tiền tại quầy
router.post('/don/:id/thu-tai-quay', authenticate, allow('Sale'), asyncHandler(async (req, res) => {
  const soTien = Math.round(Number(req.body.soTien));
  const phuongThuc = req.body.phuongThuc;
  if (!['TienMat', 'ChuyenKhoan'].includes(phuongThuc)) throw new HttpError(400, 'Phương thức phải là tiền mặt hoặc chuyển khoản');
  if (!(soTien > 0)) throw new HttpError(400, 'Số tiền thu phải lớn hơn 0');
  const idThanhToan = await withTransaction(async (conn) => {
    const [[dh]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [req.params.id]);
    if (!dh) throw new HttpError(404, 'Không tìm thấy đơn hàng');
    if (['DaHuy', 'HoanThanh'].includes(dh.TrangThai)) throw new HttpError(409, 'Không thu tiền cho đơn đã hủy hoặc đã hoàn thành');
    if (dh.TrangThai === 'ChoCoc' && new Date(dh.HanGiuCho) <= new Date()) throw new HttpError(409, 'Đơn đã quá hạn giữ chỗ');
    const tien = await congNo(conn, dh.IDDonHang);
    if (soTien > tien.conLai) throw new HttpError(400, `Số tiền thu không được vượt quá tiền còn lại (${tien.conLai.toLocaleString('vi-VN')} ₫)`);
    // Trước khi đủ cọc là khoản cọc; sau đó mọi khoản thu đều trừ vào số tiền còn lại của đơn
    const loai = dh.TrangThai === 'ChoCoc' ? 'Coc' : 'ConLai';
    const [r] = await conn.query(
      `INSERT INTO ThanhToan (IDDonHang, LoaiThanhToan, SoTien, PhuongThuc, TrangThai, IDNhanVienGhiNhan) VALUES (?, ?, ?, ?, 'ThanhCong', ?)`,
      [dh.IDDonHang, loai, soTien, phuongThuc, req.user.idNhanVien]
    );
    await guiThongBao(conn, {
      idKhachHang: dh.IDKhachHang, idDonHang: dh.IDDonHang, loai: 'XacNhanThanhToan', moc: `TT${r.insertId}`,
      tieuDe: `Studio đã nhận ${soTien.toLocaleString('vi-VN')} ₫`,
      noiDung: `Đơn ${dh.MaDonHang}: đã ghi nhận ${soTien.toLocaleString('vi-VN')} ₫ (${phuongThuc === 'TienMat' ? 'tiền mặt' : 'chuyển khoản'}).`,
    });
    await sauKhiThuTien(conn, dh.IDDonHang, req.user.id);
    return r.insertId;
  });
  res.status(201).json({ message: 'Đã ghi nhận khoản thu', idThanhToan });
}));

// ---------------------------------------------------------------- Phiếu thu (biên nhận, không phải hóa đơn điện tử)
router.get('/:id/phieu-thu', authenticate, asyncHandler(async (req, res) => {
  const [[t]] = await pool.query(
    `SELECT t.*, d.MaDonHang, d.IDDonHang, g.TenGoi, kh.HoTen AS TenKhachHang, kh.SoDienThoai, n.HoTen AS TenNguoiGhiNhan
       FROM ThanhToan t JOIN DonHang d ON d.IDDonHang = t.IDDonHang JOIN GoiDichVu g ON g.IDGoi = d.IDGoi
       JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang LEFT JOIN NhanVien n ON n.IDNhanVien = t.IDNhanVienGhiNhan
      WHERE t.IDThanhToan = ? AND t.TrangThai = 'ThanhCong'`, [req.params.id]
  );
  if (!t) throw new HttpError(404, 'Không tìm thấy phiếu thu');
  await kiemTraQuyenXemDon(req.user, t.IDDonHang);
  res.json({ ...t, congNo: await congNo(null, t.IDDonHang) });
}));

export default router;
