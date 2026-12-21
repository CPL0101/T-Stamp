import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { pool } from '../db.js';
import { HttpError, asyncHandler } from '../utils.js';

export function signToken(user) {
  return jwt.sign(
    { id: user.IDNguoiDung, vaiTro: user.VaiTro, purpose: 'session' },
    config.jwtSecret,
    { expiresIn: config.jwtExpires }
  );
}

// Xác thực: đọc JWT trong header Authorization, kiểm tra tài khoản còn hoạt động.
// Vai trò lấy từ token => đổi vai trò có hiệu lực từ lần đăng nhập kế tiếp (Bảng 2.17, mục 9).
export const authenticate = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Bạn cần đăng nhập');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, 'Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
  }
  if (payload.purpose !== 'session') throw new HttpError(401, 'Token không hợp lệ');
  const [rows] = await pool.query(
    `SELECT nd.IDNguoiDung, nd.Email, nd.TrangThai, kh.IDKhachHang, nv.IDNhanVien,
            COALESCE(nv.HoTen, kh.HoTen) AS HoTen
       FROM NguoiDung nd
       LEFT JOIN KhachHang kh ON kh.IDNguoiDung = nd.IDNguoiDung
       LEFT JOIN NhanVien nv ON nv.IDNguoiDung = nd.IDNguoiDung
      WHERE nd.IDNguoiDung = ?`,
    [payload.id]
  );
  const u = rows[0];
  if (!u || u.TrangThai !== 'HoatDong') throw new HttpError(401, 'Tài khoản đã bị vô hiệu hóa');
  req.user = {
    id: u.IDNguoiDung,
    email: u.Email,
    hoTen: u.HoTen,
    vaiTro: payload.vaiTro,
    idKhachHang: u.IDKhachHang,
    idNhanVien: u.IDNhanVien,
  };
  next();
});

// Phân quyền theo vai trò. Quản lý studio kế thừa mọi quyền của Sale.
export function allow(...roles) {
  const set = new Set(roles);
  if (set.has('Sale')) set.add('QuanLy');
  return (req, _res, next) => {
    if (!req.user || !set.has(req.user.vaiTro)) {
      return next(new HttpError(403, 'Bạn không có quyền thực hiện chức năng này'));
    }
    next();
  };
}
