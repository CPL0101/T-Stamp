// XL22 – Báo cáo kinh doanh và hiệu suất (Quản lý) · Bảng điều khiển tổng quan
import express from 'express';
import { pool } from '../db.js';
import { authenticate, allow } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils.js';

const router = express.Router();
router.use(authenticate, allow('QuanLy'));

function kyBaoCao(q) {
  const tu = q.tu || new Date(new Date().getFullYear(), new Date().getMonth(), 1).toLocaleDateString('sv-SE');
  const den = q.den || new Date().toLocaleDateString('sv-SE');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tu) || !/^\d{4}-\d{2}-\d{2}$/.test(den)) throw new HttpError(400, 'Ngày không hợp lệ');
  if (tu > den) throw new HttpError(400, 'Từ ngày phải trước hoặc bằng đến ngày');
  if ((new Date(den) - new Date(tu)) / 86400000 > 731) throw new HttpError(400, 'Khoảng thời gian không quá 2 năm');
  return { tu, den, a: `${tu} 00:00:00`, b: `${den} 23:59:59` };
}
const so = (x) => Number(x || 0);

async function lapBaoCao(k) {
  const { a, b } = k;
  // 1. Dòng tiền
  const [[dt]] = await pool.query(
    `SELECT SUM(IF(LoaiThanhToan <> 'HoanTien', SoTien, 0)) AS Thu, SUM(IF(LoaiThanhToan = 'HoanTien', SoTien, 0)) AS Hoan
       FROM ThanhToan WHERE TrangThai = 'ThanhCong' AND ThoiGian BETWEEN ? AND ?`, [a, b]);
  const [theoNgay] = await pool.query(
    `SELECT DATE_FORMAT(ThoiGian, '%Y-%m-%d') AS Ngay, SUM(IF(LoaiThanhToan = 'HoanTien', -SoTien, SoTien)) AS SoTien
       FROM ThanhToan WHERE TrangThai = 'ThanhCong' AND ThoiGian BETWEEN ? AND ? GROUP BY Ngay ORDER BY Ngay`, [a, b]);
  // 2. Doanh thu ghi nhận: đơn hoàn thành trong kỳ (tổng giá trị) + đơn hủy trong kỳ (khoản đã thu không hoàn)
  const [[dtHT]] = await pool.query(
    `SELECT COUNT(*) AS SoDon, SUM(v.TongGiaTri) AS DoanhThu FROM LichSuTrangThai l JOIN V_CongNoDonHang v ON v.IDDonHang = l.IDDonHang
      WHERE l.TrangThaiMoi = 'HoanThanh' AND l.ThoiGian BETWEEN ? AND ?`, [a, b]);
  const [[dtHuy]] = await pool.query(
    `SELECT COUNT(*) AS SoDon, SUM(GREATEST(v.DaThanhToan, 0)) AS GiuLai FROM LichSuTrangThai l JOIN V_CongNoDonHang v ON v.IDDonHang = l.IDDonHang
      WHERE l.TrangThaiMoi = 'DaHuy' AND l.ThoiGian BETWEEN ? AND ?`, [a, b]);
  // 3. Tỷ lệ chốt đơn
  const [[chot]] = await pool.query(
    `SELECT COUNT(*) AS Tao, SUM(EXISTS (SELECT 1 FROM LichSuTrangThai l WHERE l.IDDonHang = d.IDDonHang AND l.TrangThaiMoi = 'DaCoc')) AS DaCoc
       FROM DonHang d WHERE d.NgayTao BETWEEN ? AND ?`, [a, b]);
  const [theoGoi] = await pool.query(
    `SELECT g.TenGoi, COUNT(*) AS SoDon, SUM(d.TrangThai <> 'DaHuy') AS ConHieuLuc, SUM(IF(d.TrangThai <> 'DaHuy', v.TongGiaTri, 0)) AS GiaTri
       FROM DonHang d JOIN GoiDichVu g ON g.IDGoi = d.IDGoi JOIN V_CongNoDonHang v ON v.IDDonHang = d.IDDonHang
      WHERE d.NgayTao BETWEEN ? AND ? GROUP BY g.IDGoi ORDER BY GiaTri DESC`, [a, b]);
  // 4. Hiệu suất hậu kỳ (bản nháp đầu đúng hạn) và nhiếp ảnh (buổi hoàn thành)
  const [hauKy] = await pool.query(
    `SELECT nv.HoTen, COUNT(a.IDAlbum) AS SoAlbum,
            SUM(EXISTS (SELECT 1 FROM PhienBanNhap p WHERE p.IDAlbum = a.IDAlbum AND p.SoPhienBan = 1 AND DATE(p.NgayUpload) <= a.Deadline)) AS DungHan,
            SUM(a.TrangThai IN ('DaDuyet','DaXuatFile')) AS DaDuyet
       FROM NhanVien nv LEFT JOIN Album a ON a.IDNhanVienHauKy = nv.IDNhanVien AND a.Deadline BETWEEN ? AND ?
      WHERE nv.BoPhan = 'HauKy' GROUP BY nv.IDNhanVien ORDER BY nv.HoTen`, [k.tu, k.den]);
  const [nhiepAnh] = await pool.query(
    `SELECT nv.HoTen, COUNT(DISTINCT b.IDBuoiChup) AS SoBuoi, COUNT(DISTINCT IF(pc.VaiTroTrongCa = 'ThoChinh', b.IDBuoiChup, NULL)) AS ThoChinh
       FROM NhanVien nv LEFT JOIN PhanCongChup pc ON pc.IDNhanVien = nv.IDNhanVien
       LEFT JOIN BuoiChup b ON b.IDBuoiChup = pc.IDBuoiChup AND b.TrangThai = 'HoanThanh' AND b.BatDau BETWEEN ? AND ?
      WHERE nv.BoPhan = 'NhiepAnh' GROUP BY nv.IDNhanVien ORDER BY nv.HoTen`, [a, b]);
  // 5. Khách hàng
  const [[kh]] = await pool.query(
    `SELECT COUNT(DISTINCT d.IDKhachHang) AS SoKhach,
            COUNT(DISTINCT IF(NOT EXISTS (SELECT 1 FROM DonHang x WHERE x.IDKhachHang = d.IDKhachHang AND x.NgayTao < ?), d.IDKhachHang, NULL)) AS KhachMoi
       FROM DonHang d WHERE d.NgayTao BETWEEN ? AND ?`, [a, a, b]);
  const [nguon] = await pool.query(
    `SELECT COALESCE(kh.NguonKhach, 'KhongRo') AS Nguon, COUNT(DISTINCT kh.IDKhachHang) AS SoKhach
       FROM DonHang d JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang WHERE d.NgayTao BETWEEN ? AND ? GROUP BY Nguon ORDER BY SoKhach DESC`, [a, b]);
  const [[dg]] = await pool.query(`SELECT COUNT(*) AS SoDanhGia, AVG(SoSao) AS TrungBinh FROM DanhGia WHERE NgayTao BETWEEN ? AND ?`, [a, b]);
  return {
    tu: k.tu, den: k.den,
    dongTien: { thu: so(dt.Thu), hoan: so(dt.Hoan), rong: so(dt.Thu) - so(dt.Hoan), theoNgay: theoNgay.map((x) => ({ ngay: x.Ngay, soTien: so(x.SoTien) })) },
    doanhThu: { donHoanThanh: so(dtHT.SoDon), giaTriHoanThanh: so(dtHT.DoanhThu), donHuy: so(dtHuy.SoDon), giuLaiTuDonHuy: so(dtHuy.GiuLai), tong: so(dtHT.DoanhThu) + so(dtHuy.GiuLai) },
    chotDon: { tao: so(chot.Tao), daCoc: so(chot.DaCoc), tyLe: chot.Tao ? Math.round((so(chot.DaCoc) / so(chot.Tao)) * 1000) / 10 : 0 },
    theoGoi: theoGoi.map((g) => ({ ...g, SoDon: so(g.SoDon), ConHieuLuc: so(g.ConHieuLuc), GiaTri: so(g.GiaTri) })),
    hauKy: hauKy.map((h) => ({ ...h, SoAlbum: so(h.SoAlbum), DungHan: so(h.DungHan), DaDuyet: so(h.DaDuyet), tyLe: h.SoAlbum ? Math.round((so(h.DungHan) / so(h.SoAlbum)) * 100) : null })),
    nhiepAnh: nhiepAnh.map((n) => ({ ...n, SoBuoi: so(n.SoBuoi), ThoChinh: so(n.ThoChinh) })),
    khachHang: { soKhach: so(kh.SoKhach), khachMoi: so(kh.KhachMoi), quayLai: so(kh.SoKhach) - so(kh.KhachMoi), nguon: nguon.map((n) => ({ ...n, SoKhach: so(n.SoKhach) })), soDanhGia: so(dg.SoDanhGia), diemTB: dg.TrungBinh ? Math.round(Number(dg.TrungBinh) * 10) / 10 : null },
  };
}

router.get('/', asyncHandler(async (req, res) => res.json(await lapBaoCao(kyBaoCao(req.query)))));

// Xuất Excel: CSV UTF-8 có BOM (Excel mở đúng tiếng Việt)
router.get('/xuat', asyncHandler(async (req, res) => {
  const r = await lapBaoCao(kyBaoCao(req.query));
  const dong = [];
  const them = (...c) => dong.push(c.map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(','));
  them('BÁO CÁO KINH DOANH T-STAMP STUDIO'); them('Kỳ báo cáo', r.tu, r.den); them();
  them('DÒNG TIỀN'); them('Tổng thu', r.dongTien.thu); them('Hoàn tiền', r.dongTien.hoan); them('Dòng tiền ròng', r.dongTien.rong); them();
  them('DOANH THU GHI NHẬN'); them('Đơn hoàn thành', r.doanhThu.donHoanThanh, r.doanhThu.giaTriHoanThanh); them('Đơn hủy (khoản giữ lại)', r.doanhThu.donHuy, r.doanhThu.giuLaiTuDonHuy); them('Tổng', '', r.doanhThu.tong); them();
  them('TỶ LỆ CHỐT ĐƠN'); them('Đơn tạo', r.chotDon.tao); them('Đã đặt cọc', r.chotDon.daCoc); them('Tỷ lệ (%)', r.chotDon.tyLe); them();
  them('THEO GÓI'); them('Gói', 'Số đơn', 'Còn hiệu lực', 'Giá trị'); r.theoGoi.forEach((g) => them(g.TenGoi, g.SoDon, g.ConHieuLuc, g.GiaTri)); them();
  them('HIỆU SUẤT HẬU KỲ'); them('Nhân viên', 'Album có hạn trong kỳ', 'Bản nháp đầu đúng hạn', 'Tỷ lệ (%)'); r.hauKy.forEach((h) => them(h.HoTen, h.SoAlbum, h.DungHan, h.tyLe ?? '')); them();
  them('HIỆU SUẤT NHIẾP ẢNH'); them('Nhân viên', 'Buổi hoàn thành', 'Thợ chính'); r.nhiepAnh.forEach((n) => them(n.HoTen, n.SoBuoi, n.ThoChinh)); them();
  them('KHÁCH HÀNG'); them('Khách có đơn', r.khachHang.soKhach); them('Khách mới', r.khachHang.khachMoi); them('Khách quay lại', r.khachHang.quayLai);
  them('Điểm đánh giá TB', r.khachHang.diemTB ?? '', `${r.khachHang.soDanhGia} đánh giá`); r.khachHang.nguon.forEach((n) => them(`Nguồn: ${n.Nguon}`, n.SoKhach)); them();
  them('DÒNG TIỀN THEO NGÀY'); them('Ngày', 'Số tiền'); r.dongTien.theoNgay.forEach((x) => them(x.ngay, x.soTien));
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="bao-cao_${r.tu}_${r.den}.csv"`);
  res.send('\uFEFF' + dong.join('\r\n'));
}));

// Bảng điều khiển: số liệu trong ngày và việc chờ Quản lý
router.get('/tong-quan', asyncHandler(async (req, res) => {
  const [theoTT] = await pool.query(`SELECT TrangThai, COUNT(*) AS n FROM DonHang GROUP BY TrangThai`);
  const [homNay] = await pool.query(
    `SELECT b.IDBuoiChup, b.BatDau, b.KetThuc, b.TrangThai, b.DiaDiem, p.TenPhong, d.IDDonHang, d.MaDonHang, kh.HoTen,
            (SELECT GROUP_CONCAT(nv.HoTen SEPARATOR ', ') FROM PhanCongChup pc JOIN NhanVien nv ON nv.IDNhanVien = pc.IDNhanVien WHERE pc.IDBuoiChup = b.IDBuoiChup) AS Ekip
       FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang LEFT JOIN PhongChup p ON p.IDPhong = b.IDPhong
      WHERE DATE(b.BatDau) = CURDATE() AND b.TrangThai <> 'Huy' ORDER BY b.BatDau`);
  const [[cho]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM PhuPhi WHERE TrangThai = 'ChoDuyet') AS PhuPhi,
            (SELECT COUNT(*) FROM DonHang WHERE YeuCauHuy IS NOT NULL) AS YeuCauHuy,
            (SELECT COUNT(*) FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang WHERE a.TrangThai = 'ChoPhanCong' AND d.TrangThai <> 'DaHuy') AS AlbumChoGiao,
            (SELECT COUNT(*) FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang WHERE b.TrangThai = 'ChoXepLich' AND d.TrangThai IN ('DaCoc','DaXepLich')) AS BuoiChoXep,
            (SELECT COUNT(*) FROM DonHang d JOIN V_CongNoDonHang v ON v.IDDonHang = d.IDDonHang WHERE d.TrangThai = 'ChoTatToan' AND v.TienConLai <= 0) AS ChoXuatFile,
            (SELECT COUNT(*) FROM DonHang WHERE TrangThai = 'DangIn') AS ChoBanGiao,
            (SELECT COUNT(*) FROM ThanhToan WHERE LoaiThanhToan = 'HoanTien' AND TrangThai = 'ChoXuLy') AS HoanTien,
            (SELECT COUNT(*) FROM DanhGia WHERE SoSao <= 2) AS DanhGiaThap`);
  const [[thang]] = await pool.query(
    `SELECT SUM(IF(LoaiThanhToan = 'HoanTien', -SoTien, SoTien)) AS DongTien FROM ThanhToan
      WHERE TrangThai = 'ThanhCong' AND ThoiGian >= DATE_FORMAT(CURDATE(), '%Y-%m-01')`);
  const [[dg]] = await pool.query(`SELECT AVG(SoSao) AS tb, COUNT(*) AS n FROM DanhGia`);
  res.json({
    theoTrangThai: Object.fromEntries(theoTT.map((x) => [x.TrangThai, Number(x.n)])),
    homNay, cho: Object.fromEntries(Object.entries(cho).map(([k, v]) => [k, Number(v)])),
    dongTienThang: Number(thang.DongTien || 0), danhGia: { tb: dg.tb ? Math.round(Number(dg.tb) * 10) / 10 : null, n: Number(dg.n) },
  });
}));

export default router;
