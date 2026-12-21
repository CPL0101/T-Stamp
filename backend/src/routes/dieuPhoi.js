// XL12 Điều phối lịch chụp (Quản lý studio): chọn thợ chính, thợ phụ, phòng hoặc địa điểm ngoại cảnh.
// Chặn lưu nếu một nhân viên hoặc một phòng bị phân cho hai buổi có thời gian chiếm dụng giao nhau.
import { Router } from 'express';
import { pool, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticate, allow } from '../middleware/auth.js';
import { HttpError, asyncHandler } from '../utils.js';
import { doiTrangThai, guiThongBao } from '../services/donHang.js';
import { timTrung, khoaLich } from '../services/lich.js';

const router = Router();
router.use(authenticate, allow('QuanLy'));

router.get('/', asyncHandler(async (req, res) => {
  const tu = req.query.tu || new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);
  const den = req.query.den || new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const [buoi] = await pool.query(
    `SELECT b.*, d.MaDonHang, d.TrangThai AS TrangThaiDon, g.TenGoi, kh.HoTen AS TenKhachHang, kh.SoDienThoai, p.TenPhong,
            (SELECT GROUP_CONCAT(CONCAT(pc.IDNhanVien, '|', pc.VaiTroTrongCa, '|', n.HoTen) SEPARATOR ';')
               FROM PhanCongChup pc JOIN NhanVien n ON n.IDNhanVien = pc.IDNhanVien WHERE pc.IDBuoiChup = b.IDBuoiChup) AS PhanCong
       FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang JOIN GoiDichVu g ON g.IDGoi = d.IDGoi
       JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang LEFT JOIN PhongChup p ON p.IDPhong = b.IDPhong
      WHERE d.TrangThai NOT IN ('ChoCoc', 'DaHuy') AND b.TrangThai <> 'Huy'
        AND DATE(b.BatDau) BETWEEN ? AND ?
      ORDER BY b.BatDau`, [tu, den]
  );
  for (const b of buoi) {
    b.PhanCong = b.PhanCong ? b.PhanCong.split(';').map((s) => { const [id, vaiTro, hoTen] = s.split('|'); return { idNhanVien: Number(id), vaiTro, hoTen }; }) : [];
  }
  const [nhiepAnh] = await pool.query(
    `SELECT nv.IDNhanVien, nv.HoTen FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
      WHERE nv.BoPhan = 'NhiepAnh' AND nv.TrangThai = 'DangLam' AND nd.TrangThai = 'HoatDong' ORDER BY nv.HoTen`
  );
  const [phong] = await pool.query(`SELECT * FROM PhongChup ORDER BY IDPhong`);
  res.json({ buoi, nhiepAnh, phong, tu, den });
}));

router.put('/buoi/:id', asyncHandler(async (req, res) => {
  const b = req.body;
  const idThoChinh = Number(b.idThoChinh);
  const thoPhu = [...new Set((b.idThoPhu || []).map(Number))].filter((x) => x && x !== idThoChinh);
  const ngoaiCanh = !!b.ngoaiCanh;
  const idPhong = ngoaiCanh ? null : Number(b.idPhong) || null;
  const diaDiem = ngoaiCanh ? String(b.diaDiem || '').trim() : null;
  const phutDiChuyen = ngoaiCanh ? Math.max(0, Number(b.phutDiChuyen) || 0) : 0;
  if (!idThoChinh) throw new HttpError(400, 'Mỗi buổi chụp phải có đúng một thợ chính');
  if (!ngoaiCanh && !idPhong) throw new HttpError(400, 'Chụp trong studio phải chọn phòng');
  if (ngoaiCanh && !diaDiem) throw new HttpError(400, 'Chụp ngoại cảnh phải nhập địa điểm');

  const kq = await withTransaction(async (conn) => {
    await khoaLich(conn);
    const [[buoi]] = await conn.query(
      `SELECT b.*, d.TrangThai AS TrangThaiDon, d.MaDonHang, d.IDKhachHang FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang
        WHERE b.IDBuoiChup = ? FOR UPDATE`, [req.params.id]
    );
    if (!buoi) throw new HttpError(404, 'Không tìm thấy buổi chụp');
    if (!['DaCoc', 'DaXepLich'].includes(buoi.TrangThaiDon)) throw new HttpError(409, 'Chỉ xếp lịch cho đơn đã đặt cọc và chưa chụp');
    if (!['ChoXepLich', 'DaXepLich'].includes(buoi.TrangThai)) throw new HttpError(409, 'Buổi chụp đã bắt đầu hoặc đã kết thúc');
    // Buổi tối (kết thúc sau giờ đóng cửa studio) chỉ chụp ngoại cảnh
    const ketThucBuoi = new Date(buoi.KetThuc);
    if (!ngoaiCanh && ketThucBuoi.getHours() * 60 + ketThucBuoi.getMinutes() > config.gioDongCua * 60) {
      throw new HttpError(400, `Buổi chụp kết thúc sau ${config.gioDongCua}:00 nên chỉ chụp ngoại cảnh được, không xếp phòng studio`);
    }
    if (idPhong) {
      const [[p]] = await conn.query(`SELECT TrangThai FROM PhongChup WHERE IDPhong = ?`, [idPhong]);
      if (!p || p.TrangThai !== 'HoatDong') throw new HttpError(400, 'Phòng chụp đang bảo trì hoặc không tồn tại');
    }
    const dsNhanVien = [idThoChinh, ...thoPhu];
    const [nvHopLe] = await conn.query(
      `SELECT IDNhanVien, HoTen FROM NhanVien WHERE IDNhanVien IN (?) AND TrangThai = 'DangLam'`, [dsNhanVien]
    );
    if (nvHopLe.length !== dsNhanVien.length) throw new HttpError(400, 'Có nhân viên không tồn tại hoặc đã nghỉ việc');
    const tenNV = Object.fromEntries(nvHopLe.map((n) => [n.IDNhanVien, n.HoTen]));

    const trung = await timTrung(conn, {
      idBuoi: buoi.IDBuoiChup, batDau: new Date(buoi.BatDau), ketThuc: new Date(buoi.KetThuc), phutDiChuyen, idPhong, dsNhanVien,
    });
    if (trung.length) {
      const moTa = trung.map((t) => (t.loai === 'phong'
        ? `Phòng đã dùng cho đơn ${t.maDon}`
        : `${tenNV[t.idNhanVien]} đã có lịch ở đơn ${t.maDon}`));
      throw new HttpError(409, `Trùng lịch: ${[...new Set(moTa)].join('; ')}`, { trung });
    }

    await conn.query(
      `UPDATE BuoiChup SET IDPhong = ?, DiaDiem = ?, PhutDiChuyen = ?, TrangThai = 'DaXepLich', IDQuanLyDieuPhoi = ? WHERE IDBuoiChup = ?`,
      [idPhong, diaDiem, phutDiChuyen, req.user.idNhanVien, buoi.IDBuoiChup]
    );
    await conn.query(`DELETE FROM PhanCongChup WHERE IDBuoiChup = ?`, [buoi.IDBuoiChup]);
    await conn.query(`INSERT INTO PhanCongChup (IDBuoiChup, IDNhanVien, VaiTroTrongCa) VALUES ?`,
      [dsNhanVien.map((id) => [buoi.IDBuoiChup, id, id === idThoChinh ? 'ThoChinh' : 'ThoPhu'])]);
    for (const id of dsNhanVien) {
      await guiThongBao(conn, {
        idNhanVien: id, idDonHang: buoi.IDDonHang, loai: 'GiaoViec', moc: `B${buoi.IDBuoiChup}:${id}:${new Date(buoi.BatDau).getTime() / 60000}`,
        tieuDe: `Lịch chụp mới – đơn ${buoi.MaDonHang}`,
        noiDung: `Bạn được phân công ${id === idThoChinh ? 'thợ chính' : 'thợ phụ'} buổi chụp ${new Date(buoi.BatDau).toLocaleString('vi-VN')} tại ${diaDiem || 'studio'}.`,
      });
    }
    // Đơn chuyển "Đã xếp lịch" khi mọi buổi chụp đã có thợ chính
    const [[{ thieu }]] = await conn.query(
      `SELECT COUNT(*) AS thieu FROM BuoiChup b WHERE b.IDDonHang = ? AND b.TrangThai <> 'Huy'
          AND NOT EXISTS (SELECT 1 FROM PhanCongChup pc WHERE pc.IDBuoiChup = b.IDBuoiChup AND pc.VaiTroTrongCa = 'ThoChinh')`,
      [buoi.IDDonHang]
    );
    if (Number(thieu) === 0 && buoi.TrangThaiDon === 'DaCoc') {
      await doiTrangThai(conn, buoi.IDDonHang, 'DaXepLich', req.user.id);
      return { message: 'Đã xếp lịch. Mọi buổi chụp của đơn đã có thợ chính, đơn chuyển "Đã xếp lịch".' };
    }
    return { message: Number(thieu) ? `Đã lưu. Đơn còn ${thieu} buổi chưa có thợ chính.` : 'Đã cập nhật phân công.' };
  });
  res.json(kq);
}));

export default router;
