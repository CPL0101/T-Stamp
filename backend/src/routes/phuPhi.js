// XL25 – Duyệt phụ phí phát sinh (Quản lý studio)
import express from 'express';
import { pool, withTransaction } from '../db.js';
import { authenticate, allow } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils.js';
import { congNo, guiThongBao } from '../services/donHang.js';

const router = express.Router();
router.use(authenticate, allow('QuanLy'));

router.get('/', asyncHandler(async (req, res) => {
  const trangThai = ['ChoDuyet', 'DaDuyet', 'TuChoi'].includes(req.query.trangThai) ? req.query.trangThai : null;
  const [ds] = await pool.query(
    `SELECT pp.*, d.MaDonHang, d.TrangThai AS TrangThaiDon, kh.HoTen AS TenKhachHang, b.BatDau, b.GhiChuPhatSinh,
            (SELECT GROUP_CONCAT(n.HoTen SEPARATOR ', ') FROM PhanCongChup pc JOIN NhanVien n ON n.IDNhanVien = pc.IDNhanVien
              WHERE pc.IDBuoiChup = pp.IDBuoiChup) AS EkipChup
       FROM PhuPhi pp JOIN DonHang d ON d.IDDonHang = pp.IDDonHang JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
       LEFT JOIN BuoiChup b ON b.IDBuoiChup = pp.IDBuoiChup
      ${trangThai ? 'WHERE pp.TrangThai = ?' : ''}
      ORDER BY pp.TrangThai = 'ChoDuyet' DESC, pp.IDPhuPhi DESC LIMIT 200`, trangThai ? [trangThai] : []);
  res.json(ds);
}));

async function docPhuPhi(conn, id) {
  const [[pp]] = await conn.query(
    `SELECT pp.*, d.MaDonHang, d.TrangThai AS TrangThaiDon, d.IDKhachHang FROM PhuPhi pp JOIN DonHang d ON d.IDDonHang = pp.IDDonHang
      WHERE pp.IDPhuPhi = ? FOR UPDATE`, [id]);
  if (!pp) throw new HttpError(404, 'Không tìm thấy khoản phụ phí');
  if (pp.TrangThai !== 'ChoDuyet') throw new HttpError(409, 'Khoản phụ phí đã được xử lý');
  if (['DangIn', 'HoanThanh', 'DaHuy'].includes(pp.TrangThaiDon)) throw new HttpError(409, 'Đơn đã tất toán hoặc đã đóng, không duyệt phụ phí được');
  return pp;
}

router.post('/:id/duyet', asyncHandler(async (req, res) => {
  const r = await withTransaction(async (conn) => {
    const pp = await docPhuPhi(conn, req.params.id);
    await conn.query(`UPDATE PhuPhi SET TrangThai = 'DaDuyet' WHERE IDPhuPhi = ?`, [pp.IDPhuPhi]);
    const tien = await congNo(conn, pp.IDDonHang);
    await guiThongBao(conn, {
      idKhachHang: pp.IDKhachHang, idDonHang: pp.IDDonHang, loai: 'DoiTrangThai', moc: `PP${pp.IDPhuPhi}:duyet`,
      tieuDe: `Đơn ${pp.MaDonHang}: phụ phí phát sinh`,
      noiDung: `Phụ phí "${pp.LyDo}" ${Number(pp.SoTien).toLocaleString('vi-VN')} ₫ đã được tính vào đơn. Số tiền còn lại: ${tien.conLai.toLocaleString('vi-VN')} ₫.`,
    });
    return tien;
  });
  res.json({ message: 'Đã duyệt phụ phí, tổng giá trị đơn được tính lại', taiChinh: r });
}));

router.post('/:id/tu-choi', asyncHandler(async (req, res) => {
  const lyDo = req.body.lyDo?.trim();
  if (!lyDo) throw new HttpError(400, 'Từ chối phải ghi lý do');
  await withTransaction(async (conn) => {
    const pp = await docPhuPhi(conn, req.params.id);
    await conn.query(`UPDATE PhuPhi SET TrangThai = 'TuChoi', LyDoTuChoi = ? WHERE IDPhuPhi = ?`, [lyDo, pp.IDPhuPhi]);
    const [ekip] = pp.IDBuoiChup ? await conn.query(`SELECT IDNhanVien FROM PhanCongChup WHERE IDBuoiChup = ?`, [pp.IDBuoiChup]) : [[]];
    for (const { IDNhanVien } of ekip) {
      await guiThongBao(conn, {
        idNhanVien: IDNhanVien, idDonHang: pp.IDDonHang, loai: 'GiaoViec', moc: `PP${pp.IDPhuPhi}:tuchoi`,
        tieuDe: `Phụ phí đơn ${pp.MaDonHang} bị từ chối`, noiDung: `"${pp.LyDo}" – lý do: ${lyDo}`,
      });
    }
  });
  res.json({ message: 'Đã từ chối phụ phí và báo nhiếp ảnh viên' });
}));

export default router;
