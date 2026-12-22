// Chức năng chỉ dành cho buổi demo/bảo vệ đồ án: "Đổi vai trò nhanh".
// Chỉ hoạt động khi DEMO_MODE=true và chỉ cho các tài khoản demo có đuôi @tstamp.test.
// Khi triển khai thật, đặt DEMO_MODE=false để tắt hoàn toàn.
import { Router } from 'express';
import { pool } from '../db.js';
import { config } from '../config.js';
import { HttpError, asyncHandler } from '../utils.js';
import { dangNhapThanhCong } from './auth.js';
import { authenticate, allow } from '../middleware/auth.js';

const router = Router();

router.use((_req, _res, next) => {
  if (!config.demoMode) return next(new HttpError(404, 'Không tìm thấy'));
  next();
});

router.get('/tai-khoan', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT nd.Email, nd.VaiTro, COALESCE(nv.HoTen, kh.HoTen) AS HoTen
       FROM NguoiDung nd
       LEFT JOIN KhachHang kh ON kh.IDNguoiDung = nd.IDNguoiDung
       LEFT JOIN NhanVien nv ON nv.IDNguoiDung = nd.IDNguoiDung
      WHERE nd.Email LIKE '%@tstamp.test' AND nd.TrangThai = 'HoatDong'
      ORDER BY FIELD(nd.VaiTro,'QuanLy','Sale','NhiepAnh','HauKy','KhachHang'), nd.IDNguoiDung`
  );
  res.json(rows);
}));

router.post('/dang-nhap-nhanh', asyncHandler(async (req, res) => {
  const email = String(req.body.email || '').toLowerCase();
  if (!email.endsWith('@tstamp.test')) throw new HttpError(400, 'Chỉ dùng cho tài khoản demo');
  const [[user]] = await pool.query(`SELECT * FROM NguoiDung WHERE Email = ? AND TrangThai = 'HoatDong'`, [email]);
  if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản demo');
  res.json(await dangNhapThanhCong(user));
}));

// Hộp thư demo: email hệ thống gửi tới tài khoản demo (@tstamp.test)
router.get('/hop-thu', asyncHandler(async (_req, res) => {
  const { docHopThuDemo } = await import('../services/mail.js');
  res.json(docHopThuDemo());
}));

// Quản lý nạp lại dữ liệu mẫu ngay (không cần đợi 03:00): xóa mọi đơn, tài khoản tự tạo và ảnh
router.post('/nap-lai-du-lieu', authenticate, allow('QuanLy'), asyncHandler(async (_req, res) => {
  const { datLaiDuLieuDemo } = await import('../services/resetDemo.js');
  await datLaiDuLieuDemo();
  res.json({ message: 'Đã nạp lại dữ liệu mẫu. Vui lòng đăng nhập lại.' });
}));

// Tua đến giờ chụp: dời buổi chụp đã xếp lịch về thời điểm hiện tại (giữ nguyên thời lượng, ekip, phòng) để
// trình diễn tiếp vòng đời đơn mà không phải chờ. Quy tắc "bắt đầu từ 30 phút trước giờ chụp" (XL14) giữ nguyên.
router.post('/buoi/:id/den-gio', authenticate, allow('NhiepAnh'), asyncHandler(async (req, res) => {
  const [[b]] = await pool.query(
    `SELECT b.*, d.MaDonHang, d.TrangThai AS TrangThaiDon FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang
       JOIN PhanCongChup pc ON pc.IDBuoiChup = b.IDBuoiChup AND pc.IDNhanVien = ? WHERE b.IDBuoiChup = ?`, [req.user.idNhanVien, req.params.id]);
  if (!b) throw new HttpError(404, 'Không tìm thấy buổi chụp được phân công cho bạn');
  if (b.TrangThai !== 'DaXepLich' || b.TrangThaiDon !== 'DaXepLich') throw new HttpError(409, 'Chỉ tua được buổi chụp của đơn đang ở trạng thái "Đã xếp lịch"');
  // MySQL gán lần lượt từ trái sang phải: tính KetThuc theo BatDau cũ trước, rồi mới đổi BatDau
  await pool.query(
    `UPDATE BuoiChup SET KetThuc = DATE_ADD(NOW(), INTERVAL TIMESTAMPDIFF(MINUTE, BatDau, KetThuc) MINUTE), BatDau = NOW()
      WHERE IDBuoiChup = ? AND TrangThai = 'DaXepLich'`, [b.IDBuoiChup]);
  res.json({ message: `Đã tua buổi chụp ${b.MaDonHang} từ ${new Date(b.BatDau).toLocaleString('vi-VN')} về bây giờ. Bấm "Bắt đầu chụp" để tiếp tục.` });
}));

export default router;
