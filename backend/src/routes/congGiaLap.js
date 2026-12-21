// CỔNG THANH TOÁN GIẢ LẬP – thay cho VNPay/MoMo/PayOS để hệ thống chạy khép kín không cần Internet.
// Đóng vai "hệ thống ngoài": hiển thị thông tin giao dịch, khi khách bấm Thanh toán thì cổng
// ký dữ liệu bằng HMAC và gọi IPN về hệ thống (/api/thanh-toan/ipn) như cổng thật.
import { Router } from 'express';
import { pool } from '../db.js';
import { config } from '../config.js';
import { HttpError, asyncHandler } from '../utils.js';
import { kyDuLieu } from './thanhToan.js';

const router = Router();

router.get('/:ma', asyncHandler(async (req, res) => {
  const [[gd]] = await pool.query(
    `SELECT t.MaGiaoDichCong, t.SoTien, t.LoaiThanhToan, t.TrangThai, d.MaDonHang, d.IDDonHang
       FROM ThanhToan t JOIN DonHang d ON d.IDDonHang = t.IDDonHang WHERE t.MaGiaoDichCong = ?`, [req.params.ma]
  );
  if (!gd) throw new HttpError(404, 'Không tìm thấy giao dịch');
  res.json(gd);
}));

router.post('/:ma/ket-qua', asyncHandler(async (req, res) => {
  const [[gd]] = await pool.query(`SELECT SoTien, IDDonHang FROM ThanhToan WHERE MaGiaoDichCong = ?`, [req.params.ma]);
  if (!gd) throw new HttpError(404, 'Không tìm thấy giao dịch');
  const data = {
    maGiaoDich: req.params.ma,
    soTien: Number(gd.SoTien),
    ketQua: req.body.thanhCong ? '00' : '24', // 00: thành công, 24: khách hủy giao dịch
    thoiGian: new Date().toISOString(),
  };
  data.chuKy = kyDuLieu(data);
  const r = await fetch(`http://127.0.0.1:${config.port}/api/thanh-toan/ipn`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  const ipn = await r.json();
  res.json({ ketQua: data.ketQua, ipn, idDonHang: gd.IDDonHang });
}));

export default router;
