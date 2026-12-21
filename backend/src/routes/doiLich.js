// XL13 – Đổi lịch buổi chụp (khách gửi yêu cầu; Sale hoặc Quản lý thực hiện)
// - Còn ít nhất 24 giờ trước giờ chụp cũ (trừ trường hợp thời tiết do Quản lý quyết định)
// - Kiểm tra trùng phòng và trùng lịch nhân viên đang được phân công tại khung giờ mới (như XL12)
// - Nhân viên bị trùng ở giờ mới: gỡ phân công; thiếu thợ chính thì buổi về "Chờ xếp lịch" để Quản lý xếp lại
// - Khung giờ mới trùng phòng / hết công suất: báo lỗi kèm gợi ý khung giờ trống
import express from 'express';
import { pool, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticate, allow } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils.js';
import { guiThongBao, kiemTraQuyenXemDon } from '../services/donHang.js';
import { pad, toSql, addMin, conCongSuat, timTrung, khoaLich, kiemTraKhungGio, gioDong } from '../services/lich.js';

const router = express.Router();
router.use(authenticate, allow('Sale'));

const TRANG_THAI_DON_DUOC_DOI = ['ChoCoc', 'DaCoc', 'DaXepLich'];

async function docBuoi(conn, id, khoa = false) {
  const [[b]] = await conn.query(
    `SELECT b.*, d.MaDonHang, d.TrangThai AS TrangThaiDon, d.IDKhachHang,
            TIMESTAMPDIFF(MINUTE, b.BatDau, b.KetThuc) AS ThoiLuong
       FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang WHERE b.IDBuoiChup = ? ${khoa ? 'FOR UPDATE' : ''}`, [id]);
  if (!b) throw new HttpError(404, 'Không tìm thấy buổi chụp');
  return b;
}

// Đánh giá một khung giờ cho buổi chụp: { trong, lyDo, thoBiGo[] }
async function danhGiaKhung(conn, b, batDau, dsNhanVien) {
  const ketThuc = addMin(batDau, b.ThoiLuong);
  if (b.IDPhong) {
    const trungPhong = await timTrung(conn, { idBuoi: b.IDBuoiChup, batDau, ketThuc, phutDiChuyen: b.PhutDiChuyen, idPhong: b.IDPhong, dsNhanVien: [] });
    if (trungPhong.length) return { trong: false, lyDo: `Phòng đã dùng cho đơn ${trungPhong[0].maDon}` };
  }
  const cs = await conCongSuat(conn, batDau, ketThuc, !b.DiaDiem, { boQuaBuoi: b.IDBuoiChup });
  if (!cs.ok) return { trong: false, lyDo: cs.conTho <= 0 ? 'Hết nhiếp ảnh viên' : 'Hết phòng chụp' };
  const trungNV = dsNhanVien.length
    ? await timTrung(conn, { idBuoi: b.IDBuoiChup, batDau, ketThuc, phutDiChuyen: b.PhutDiChuyen, idPhong: null, dsNhanVien: dsNhanVien.map((n) => n.IDNhanVien) })
    : [];
  const thoBiGo = dsNhanVien.filter((n) => trungNV.some((t) => t.idNhanVien === n.IDNhanVien));
  return { trong: true, lyDo: null, thoBiGo };
}

async function phanCong(conn, idBuoi) {
  const [ds] = await conn.query(
    `SELECT pc.IDNhanVien, pc.VaiTroTrongCa, n.HoTen FROM PhanCongChup pc JOIN NhanVien n ON n.IDNhanVien = pc.IDNhanVien WHERE pc.IDBuoiChup = ?`, [idBuoi]);
  return ds;
}

const duocBoQua24h = (req) => req.user.vaiTro === 'QuanLy' && (req.body?.thoiTiet === true || req.query.thoiTiet === '1');

async function khungTrongTrongNgay(conn, b, ngay, dsNhanVien, boQua24h) {
  const kq = [];
  for (let phut = config.gioMoCua * 60; phut + b.ThoiLuong <= gioDong(!!b.DiaDiem) * 60; phut += 30) {
    const gio = `${pad(Math.floor(phut / 60))}:${pad(phut % 60)}`;
    const batDau = new Date(`${ngay}T${gio}:00`);
    const cu = new Date(b.BatDau).getTime() === batDau.getTime();
    if (batDau.getTime() < Date.now() + (boQua24h ? 60 * 60000 : 24 * 3600000)) {
      kq.push({ gio, trong: false, lyDo: boQua24h ? 'Đã qua hoặc quá sát giờ' : 'Phải đổi sang giờ cách hiện tại ít nhất 24 giờ' });
      continue;
    }
    if (cu) { kq.push({ gio, trong: false, lyDo: 'Giờ hiện tại của buổi chụp' }); continue; }
    const dg = await danhGiaKhung(conn, b, batDau, dsNhanVien);
    kq.push({ gio, trong: dg.trong, lyDo: dg.lyDo, thoBiGo: dg.thoBiGo?.map((n) => n.HoTen) || [] });
  }
  return kq;
}

// Khung giờ trống của một ngày cho buổi chụp (giữ nguyên thời lượng, phòng / địa điểm)
router.get('/buoi/:id/khung-gio', asyncHandler(async (req, res) => {
  const { ngay } = req.query;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ngay || '')) throw new HttpError(400, 'Ngày không hợp lệ');
  const b = await docBuoi(pool, req.params.id);
  const dsNV = await phanCong(pool, b.IDBuoiChup);
  res.json({ thoiLuongPhut: b.ThoiLuong, slots: await khungTrongTrongNgay(pool, b, ngay, dsNV, duocBoQua24h(req)) });
}));

router.post('/buoi/:id', asyncHandler(async (req, res) => {
  const lyDo = req.body.lyDo?.trim();
  if (!lyDo) throw new HttpError(400, 'Vui lòng nhập lý do đổi lịch');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(req.body.batDau || '')) throw new HttpError(400, 'Thời điểm bắt đầu mới không hợp lệ');
  const batDau = new Date(`${req.body.batDau}:00`);
  const thoiTiet = duocBoQua24h(req);
  if (req.body.thoiTiet && !thoiTiet) throw new HttpError(403, 'Chỉ Quản lý studio được đổi lịch gấp do thời tiết');

  const kq = await withTransaction(async (conn) => {
    await khoaLich(conn);
    const b = await docBuoi(conn, req.params.id, true);
    await kiemTraQuyenXemDon(req.user, b.IDDonHang);
    if (!TRANG_THAI_DON_DUOC_DOI.includes(b.TrangThaiDon)) throw new HttpError(409, 'Đơn đã chụp, đã hủy hoặc đã hoàn tất, không đổi lịch được');
    if (!['ChoXepLich', 'DaXepLich'].includes(b.TrangThai)) throw new HttpError(409, 'Chỉ đổi lịch được buổi chụp chưa bắt đầu');
    if (!thoiTiet && new Date(b.BatDau).getTime() - Date.now() < 24 * 3600000) {
      throw new HttpError(409, 'Chỉ đổi lịch khi còn ít nhất 24 giờ trước giờ chụp cũ. Trường hợp thời tiết xấu, Quản lý studio được đổi gấp.');
    }
    if (thoiTiet && batDau.getTime() < Date.now() + 60 * 60000) throw new HttpError(400, 'Giờ mới phải sau hiện tại ít nhất 1 giờ');
    const ketThuc = kiemTraKhungGio(batDau, b.ThoiLuong, { boQua24h: thoiTiet, ngoaiCanh: !!b.DiaDiem });
    if (batDau.getTime() === new Date(b.BatDau).getTime()) throw new HttpError(400, 'Giờ mới trùng với giờ hiện tại của buổi chụp');

    const dsNV = await phanCong(conn, b.IDBuoiChup);
    const dg = await danhGiaKhung(conn, b, batDau, dsNV);
    if (!dg.trong) {
      const ngay = req.body.batDau.slice(0, 10);
      const goiY = (await khungTrongTrongNgay(conn, b, ngay, dsNV, thoiTiet)).filter((s) => s.trong).map((s) => s.gio);
      throw new HttpError(409, `Không đổi được: ${dg.lyDo}.${goiY.length ? ` Khung giờ còn trống trong ngày: ${goiY.slice(0, 6).join(', ')}` : ' Ngày này không còn khung giờ trống.'}`, { goiY });
    }

    const cu = new Date(b.BatDau);
    const ghiChu = `[${new Date().toLocaleString('vi-VN')}] Đổi lịch từ ${cu.toLocaleString('vi-VN')} sang ${batDau.toLocaleString('vi-VN')}${thoiTiet ? ' (thời tiết)' : ''}: ${lyDo}`;
    await conn.query(
      `UPDATE BuoiChup SET BatDau = ?, KetThuc = ?, GhiChuPhatSinh = CONCAT_WS('\n', GhiChuPhatSinh, ?) WHERE IDBuoiChup = ?`,
      [toSql(batDau), toSql(ketThuc), ghiChu, b.IDBuoiChup]);

    // Gỡ phân công của nhân viên bị trùng ở giờ mới
    if (dg.thoBiGo.length) {
      await conn.query(`DELETE FROM PhanCongChup WHERE IDBuoiChup = ? AND IDNhanVien IN (?)`, [b.IDBuoiChup, dg.thoBiGo.map((n) => n.IDNhanVien)]);
    }
    const conLai = dsNV.filter((n) => !dg.thoBiGo.some((x) => x.IDNhanVien === n.IDNhanVien));
    const matThoChinh = !conLai.some((n) => n.VaiTroTrongCa === 'ThoChinh');
    if (matThoChinh && b.TrangThai === 'DaXepLich') {
      await conn.query(`UPDATE BuoiChup SET TrangThai = 'ChoXepLich' WHERE IDBuoiChup = ?`, [b.IDBuoiChup]);
    }

    // Thông báo: khách, nhân viên còn được phân công, nhân viên bị gỡ, Quản lý (khi cần xếp lại)
    const moc = `DL${b.IDBuoiChup}:${batDau.getTime() / 60000}`;
    const gioMoi = batDau.toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' });
    await guiThongBao(conn, {
      idKhachHang: b.IDKhachHang, idDonHang: b.IDDonHang, loai: 'NhacLichChup', moc,
      tieuDe: `Đơn ${b.MaDonHang}: lịch chụp đã đổi`, noiDung: `Buổi chụp được dời sang ${gioMoi}. Lý do: ${lyDo}`,
    });
    for (const n of conLai) {
      await guiThongBao(conn, { idNhanVien: n.IDNhanVien, idDonHang: b.IDDonHang, loai: 'GiaoViec', moc,
        tieuDe: `Đổi lịch chụp – đơn ${b.MaDonHang}`, noiDung: `Buổi chụp của bạn được dời sang ${gioMoi}.` });
    }
    for (const n of dg.thoBiGo) {
      await guiThongBao(conn, { idNhanVien: n.IDNhanVien, idDonHang: b.IDDonHang, loai: 'GiaoViec', moc: `${moc}:go`,
        tieuDe: `Gỡ phân công – đơn ${b.MaDonHang}`, noiDung: `Buổi chụp được dời sang ${gioMoi}, trùng lịch khác của bạn nên bạn được gỡ khỏi buổi này.` });
    }
    if (dg.thoBiGo.length) {
      const [ql] = await conn.query(`SELECT nv.IDNhanVien FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
                                      WHERE nd.VaiTro = 'QuanLy' AND nd.TrangThai = 'HoatDong'`);
      for (const { IDNhanVien } of ql) {
        await guiThongBao(conn, { idNhanVien: IDNhanVien, idDonHang: b.IDDonHang, loai: 'GiaoViec', moc: `${moc}:ql`,
          tieuDe: `Cần xếp lại thợ – đơn ${b.MaDonHang}`,
          noiDung: `Buổi chụp dời sang ${gioMoi}; ${dg.thoBiGo.map((n) => n.HoTen).join(', ')} bị trùng lịch nên đã được gỡ.` });
      }
    }
    return { thoBiGo: dg.thoBiGo.map((n) => n.HoTen), canXepLai: matThoChinh && dsNV.length > 0 };
  });

  res.json({
    message: kq.thoBiGo.length
      ? `Đã đổi lịch. ${kq.thoBiGo.join(', ')} bị trùng lịch ở giờ mới nên đã được gỡ${kq.canXepLai ? '; buổi chụp về "Chờ xếp lịch" để Quản lý phân công lại' : ''}.`
      : 'Đã đổi lịch và báo khách cùng nhân viên liên quan.',
    ...kq,
  });
}));

export default router;
