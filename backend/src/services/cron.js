// Bộ hẹn giờ (tác nhân "Bộ hẹn giờ" trong báo cáo) – chạy định kỳ mỗi phút.
// XL09: hủy giữ chỗ quá hạn (đơn Chờ cọc quá HanGiuCho chưa đặt cọc => Đã hủy, giải phóng khung giờ)
import { pool, withTransaction } from '../db.js';
import { doiTrangThai } from './donHang.js';
import { thuLaiPreview } from './anh.js';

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

export function startCron() {
  const chay = () => {
    huyGiuChoQuaHan().catch((e) => console.error('[cron]', e.message));
    thuLaiPreview().catch((e) => console.error('[cron] preview', e.message)); // XL15: thử lại ảnh chưa có preview
  };
  chay();
  setInterval(chay, 60 * 1000);
}
