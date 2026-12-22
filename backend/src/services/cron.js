// Bộ hẹn giờ (tác nhân "Bộ hẹn giờ" trong báo cáo) – chạy định kỳ mỗi phút.
// XL09: hủy giữ chỗ quá hạn (đơn Chờ cọc quá HanGiuCho chưa đặt cọc => Đã hủy, giải phóng khung giờ)
import { config } from '../config.js';
import { pool, withTransaction } from '../db.js';
import { doiTrangThai, guiThongBao } from './donHang.js';
import { xoa } from './storage.js';
import { thuLaiPreview } from './anh.js';
import { donFileRac } from './khoAnh.js';

export async function huyGiuChoQuaHan() {
  const [ds] = await pool.query(`SELECT IDDonHang FROM DonHang WHERE TrangThai = 'ChoCoc' AND HanGiuCho <= NOW()`);
  for (const { IDDonHang } of ds) {
    await withTransaction(async (conn) => {
      await doiTrangThai(conn, IDDonHang, 'DaHuy', null, { tuTrangThai: ['ChoCoc'] });
      await conn.query(`UPDATE DonHang SET LyDoHuy = 'Quá hạn giữ chỗ 30 phút chưa đặt cọc' WHERE IDDonHang = ?`, [IDDonHang]);
      await conn.query(`UPDATE BuoiChup SET TrangThai = 'Huy' WHERE IDDonHang = ?`, [IDDonHang]);
    }).catch((e) => console.error('[cron] Lỗi hủy giữ chỗ', IDDonHang, e.message));
  }
  if (ds.length) console.log(`[cron] Đã hủy ${ds.length} đơn quá hạn giữ chỗ`);
}

// XL21 – Nhắc tự động. Mốc (MocKichHoat) cố định cho mỗi lần nhắc nên mỗi mốc chỉ gửi một lần dù cron chạy mỗi phút.
export async function nhacTuDong() {
  // Nhắc lịch chụp trước 24 giờ: khách + ekip
  const [buoi] = await pool.query(
    `SELECT b.IDBuoiChup, b.BatDau, b.DiaDiem, d.IDDonHang, d.MaDonHang, d.IDKhachHang FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang
      WHERE b.TrangThai = 'DaXepLich' AND d.TrangThai = 'DaXepLich' AND b.BatDau BETWEEN NOW() AND DATE_ADD(NOW(), INTERVAL 24 HOUR)`);
  for (const b of buoi) {
    const gio = new Date(b.BatDau).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
    await guiThongBao(pool, { idKhachHang: b.IDKhachHang, idDonHang: b.IDDonHang, loai: 'NhacLichChup', moc: `NL${b.IDBuoiChup}:${new Date(b.BatDau).getTime() / 60000}`,
      tieuDe: `Nhắc lịch chụp – đơn ${b.MaDonHang}`, noiDung: `Buổi chụp của bạn bắt đầu lúc ${gio} tại ${b.DiaDiem || 'studio'}. Vui lòng đến sớm 15 phút.` });
    const [ekip] = await pool.query(`SELECT IDNhanVien FROM PhanCongChup WHERE IDBuoiChup = ?`, [b.IDBuoiChup]);
    for (const { IDNhanVien } of ekip) {
      await guiThongBao(pool, { idNhanVien: IDNhanVien, idDonHang: b.IDDonHang, loai: 'NhacLichChup', moc: `NL${b.IDBuoiChup}:${new Date(b.BatDau).getTime() / 60000}`,
        tieuDe: `Lịch chụp ngày mai – đơn ${b.MaDonHang}`, noiDung: `Buổi chụp lúc ${gio} tại ${b.DiaDiem || 'studio'}.` });
    }
  }
  // Buổi chụp xong quá 24 giờ mà chưa gửi ảnh cho khách: nhắc ekip một lần (đơn đang dừng chờ bước này)
  const [chuaGui] = await pool.query(
    `SELECT b.IDBuoiChup, d.IDDonHang, d.MaDonHang, pc.IDNhanVien FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang
       JOIN PhanCongChup pc ON pc.IDBuoiChup = b.IDBuoiChup
      WHERE b.TrangThai = 'HoanThanh' AND b.NgayGuiAnh IS NULL AND d.TrangThai = 'DaXepLich' AND b.KetThuc < DATE_SUB(NOW(), INTERVAL 24 HOUR)`);
  for (const b of chuaGui) {
    await guiThongBao(pool, { idNhanVien: b.IDNhanVien, idDonHang: b.IDDonHang, loai: 'GiaoViec', moc: `GA${b.IDBuoiChup}`,
      tieuDe: `Chưa gửi ảnh cho khách – đơn ${b.MaDonHang}`, noiDung: 'Buổi chụp đã xong hơn 24 giờ. Vào "Tải ảnh lên", kiểm tra bộ ảnh rồi bấm "Gửi ảnh cho khách".' });
  }
  // Nhắc theo bước đơn: mỗi 3 ngày khách chưa thao tác thì nhắc một lần, tối đa 3 lần (ngày 3, 6, 9);
  // sau đó Sale chăm sóc thủ công, quá 30 ngày sau lần nhắc cuối Quản lý được đóng đơn bỏ ngang (XL10)
  const buoc = [
    ['DaChup', 'NhacChonAnh', 'Ảnh của bạn đang chờ được chọn', 'Vui lòng chọn và chốt danh sách ảnh để studio bắt đầu hậu kỳ.'],
    ['ChoDuyetLayout', 'NhacDuyetLayout', 'Bản nháp album đang chờ bạn duyệt', 'Vui lòng xem album, ghim nhận xét hoặc duyệt.'],
    ['ChoTatToan', 'NhacTatToan', 'Vui lòng tất toán đơn hàng', 'Album đã duyệt. Thanh toán phần còn lại để studio xuất file in và bàn giao.'],
  ];
  for (const [tt, loai, tieuDe, noiDung] of buoc) {
    const [ds] = await pool.query(
      `SELECT d.IDDonHang, d.MaDonHang, d.IDKhachHang, TIMESTAMPDIFF(DAY, MAX(l.ThoiGian), NOW()) AS SoNgay
         FROM DonHang d JOIN LichSuTrangThai l ON l.IDDonHang = d.IDDonHang AND l.TrangThaiMoi = d.TrangThai
        WHERE d.TrangThai = ?
          AND (d.TrangThai <> 'ChoTatToan' OR (SELECT v.TienConLai FROM V_CongNoDonHang v WHERE v.IDDonHang = d.IDDonHang) > 0)
        GROUP BY d.IDDonHang HAVING SoNgay BETWEEN 3 AND 11`, [tt]);
    for (const d of ds) {
      await guiThongBao(pool, { idKhachHang: d.IDKhachHang, idDonHang: d.IDDonHang, loai, moc: `${d.IDDonHang}:${tt}:${Math.floor(d.SoNgay / 3)}`,
        tieuDe: `Đơn ${d.MaDonHang}: ${tieuDe.toLowerCase()}`, noiDung });
    }
  }
  // Nhắc đánh giá 3 ngày sau khi hoàn thành (một lần)
  const [chuaDG] = await pool.query(
    `SELECT d.IDDonHang, d.MaDonHang, d.IDKhachHang FROM DonHang d WHERE d.TrangThai = 'HoanThanh' AND d.NgayHoanThanh <= DATE_SUB(NOW(), INTERVAL 3 DAY)
        AND NOT EXISTS (SELECT 1 FROM DanhGia g WHERE g.IDDonHang = d.IDDonHang)`);
  for (const d of chuaDG) {
    await guiThongBao(pool, { idKhachHang: d.IDKhachHang, idDonHang: d.IDDonHang, loai: 'NhacDanhGia', moc: `${d.IDDonHang}:danhgia:2`,
      tieuDe: `Đơn ${d.MaDonHang}: mời bạn đánh giá dịch vụ`, noiDung: 'Hãy dành 1 phút đánh giá để studio phục vụ tốt hơn.' });
  }
}

// XL27 – Nhắc trước 7 ngày và dọn ảnh hết hạn lưu trữ (6 tháng sau khi hoàn thành)
export async function donDuLieuHetHan() {
  const [sapHet] = await pool.query(
    `SELECT IDDonHang, MaDonHang, IDKhachHang, HanLuuTru FROM DonHang WHERE TrangThai = 'HoanThanh' AND HanLuuTru BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 7 DAY)`);
  for (const d of sapHet) {
    await guiThongBao(pool, { idKhachHang: d.IDKhachHang, idDonHang: d.IDDonHang, loai: 'NhacHetHanLuuTru', moc: `${d.IDDonHang}:luutru`,
      tieuDe: `Ảnh đơn ${d.MaDonHang} sắp hết hạn lưu trữ`, noiDung: `Ảnh thành phẩm sẽ bị xóa sau ngày ${new Date(d.HanLuuTru).toLocaleDateString('vi-VN')}. Vui lòng tải về máy.` });
  }
  const [anh] = await pool.query(
    `SELECT a.IDAnh, a.FileGocKey, a.FilePreviewKey, a.FileThanhPhamKey FROM Anh a JOIN BuoiChup b ON b.IDBuoiChup = a.IDBuoiChup
       JOIN DonHang d ON d.IDDonHang = b.IDDonHang WHERE d.TrangThai = 'HoanThanh' AND d.HanLuuTru < CURDATE() AND a.DaXoaFile = FALSE LIMIT 500`);
  for (const a of anh) {
    for (const k of [a.FileGocKey, a.FilePreviewKey, a.FilePreviewKey?.replace('/preview/', '/thumb/'), a.FileThanhPhamKey]) if (k) await xoa(k).catch(() => {});
    await pool.query(`UPDATE Anh SET DaXoaFile = TRUE WHERE IDAnh = ?`, [a.IDAnh]);
  }
  if (anh.length) console.log(`[cron] Đã xóa ${anh.length} ảnh hết hạn lưu trữ`);
}

let ngayDaReset = null;
async function resetHangDem() {
  if (!config.demoMode || !config.resetHangDem) return;
  const now = new Date();
  const ngay = now.toLocaleDateString('sv-SE');
  if (now.getHours() !== 3 || ngayDaReset === ngay) return;
  ngayDaReset = ngay;
  const { datLaiDuLieuDemo } = await import('./resetDemo.js');
  await datLaiDuLieuDemo();
}

export function startCron() {
  const chay = () => {
    resetHangDem().catch((e) => console.error('[cron] reset', e.message));
    huyGiuChoQuaHan().catch((e) => console.error('[cron]', e.message));
    thuLaiPreview().catch((e) => console.error('[cron] preview', e.message)); // XL15: thử lại ảnh chưa có preview
    nhacTuDong().catch((e) => console.error('[cron] nhắc', e.message)); // XL21
    donDuLieuHetHan().catch((e) => console.error('[cron] lưu trữ', e.message)); // XL27
  };
  const donRac = () => donFileRac().catch((e) => console.error('[cron] dọn file', e.message));
  chay(); donRac();
  setInterval(chay, 60 * 1000);
  setInterval(donRac, 3600 * 1000);
}
