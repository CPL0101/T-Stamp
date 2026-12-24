// XL01 – Đăng nhập, đặt lại mật khẩu; XL23 – Đăng ký tài khoản khách hàng
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { pool, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticate, signToken } from '../middleware/auth.js';
import { HttpError, asyncHandler, required, EMAIL_RE, SDT_RE, MATKHAU_RE } from '../utils.js';
import { createActionToken, verifyActionToken, matchesFingerprint } from '../services/actionToken.js';
import { sendMail, khungEmail } from '../services/mail.js';

const router = Router();
const SO_LAN_SAI_TOI_DA = 5;
const PHUT_KHOA = 15;

// Trang đầu tiên sau đăng nhập theo vai trò (Bảng 2.18, 2.19)
export const TRANG_CHU_THEO_VAI_TRO = {
  KhachHang: '/don-cua-toi',
  Sale: '/quan-tri/don-hang',
  QuanLy: '/quan-tri',
  NhiepAnh: '/quan-tri/lich-chup',
  HauKy: '/quan-tri/album',
};

async function thongTinPhien(idNguoiDung) {
  const [rows] = await pool.query(
    `SELECT nd.IDNguoiDung, nd.Email, nd.SoDienThoai, nd.VaiTro, kh.IDKhachHang, nv.IDNhanVien, nv.BoPhan,
            COALESCE(nv.HoTen, kh.HoTen) AS HoTen, kh.DiemTichLuy
       FROM NguoiDung nd
       LEFT JOIN KhachHang kh ON kh.IDNguoiDung = nd.IDNguoiDung
       LEFT JOIN NhanVien nv ON nv.IDNguoiDung = nd.IDNguoiDung
      WHERE nd.IDNguoiDung = ?`,
    [idNguoiDung]
  );
  const u = rows[0];
  return {
    id: u.IDNguoiDung,
    email: u.Email,
    soDienThoai: u.SoDienThoai,
    hoTen: u.HoTen,
    vaiTro: u.VaiTro,
    idKhachHang: u.IDKhachHang,
    idNhanVien: u.IDNhanVien,
    diemTichLuy: u.DiemTichLuy ?? null,
    trangChu: TRANG_CHU_THEO_VAI_TRO[u.VaiTro],
  };
}

// Đăng nhập hoàn tất: reset bộ đếm sai, cấp JWT
export async function dangNhapThanhCong(user) {
  await pool.query(`UPDATE NguoiDung SET SoLanSaiMatKhau = 0, KhoaDen = NULL WHERE IDNguoiDung = ?`, [user.IDNguoiDung]);
  return { token: signToken(user), user: await thongTinPhien(user.IDNguoiDung) };
}

// ---------------------------------------------------------------- XL01 Đăng nhập
router.post('/dang-nhap', asyncHandler(async (req, res) => {
  required(req.body, ['email', 'matKhau']);
  const email = String(req.body.email).trim().toLowerCase();
  const [rows] = await pool.query(`SELECT * FROM NguoiDung WHERE Email = ?`, [email]);
  const user = rows[0];
  if (!user) throw new HttpError(401, 'Email hoặc mật khẩu không đúng');
  if (user.TrangThai !== 'HoatDong') throw new HttpError(403, 'Tài khoản đã bị vô hiệu hóa, vui lòng liên hệ studio');
  if (user.KhoaDen && new Date(user.KhoaDen) > new Date()) {
    const conLai = Math.ceil((new Date(user.KhoaDen) - new Date()) / 60000);
    throw new HttpError(423, `Tài khoản đang bị khóa tạm thời do nhập sai nhiều lần. Thử lại sau ${conLai} phút.`);
  }
  const ok = await bcrypt.compare(String(req.body.matKhau), user.MatKhauHash);
  if (!ok) {
    const soLan = user.SoLanSaiMatKhau + 1;
    if (soLan >= SO_LAN_SAI_TOI_DA) {
      await pool.query(
        `UPDATE NguoiDung SET SoLanSaiMatKhau = 0, KhoaDen = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE IDNguoiDung = ?`,
        [PHUT_KHOA, user.IDNguoiDung]
      );
      throw new HttpError(423, `Bạn đã nhập sai ${SO_LAN_SAI_TOI_DA} lần liên tiếp. Tài khoản bị khóa ${PHUT_KHOA} phút.`);
    }
    await pool.query(`UPDATE NguoiDung SET SoLanSaiMatKhau = ? WHERE IDNguoiDung = ?`, [soLan, user.IDNguoiDung]);
    throw new HttpError(401, `Email hoặc mật khẩu không đúng (còn ${SO_LAN_SAI_TOI_DA - soLan} lần thử)`);
  }
  res.json(await dangNhapThanhCong(user));
}));

router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const info = await thongTinPhien(req.user.id);
  // Vai trò hiệu lực là vai trò trong phiên hiện tại
  info.vaiTro = req.user.vaiTro;
  info.trangChu = TRANG_CHU_THEO_VAI_TRO[req.user.vaiTro];
  res.json(info);
}));

// ---------------------------------------------------------------- XL23 Đăng ký (khách hàng)
// Mã OTP giả lập (thay cho SMS) – lưu tạm trong bộ nhớ 5 phút
const otpStore = new Map();

router.post('/dang-ky', asyncHandler(async (req, res) => {
  const b = req.body;
  required(b, ['email', 'hoTen', 'soDienThoai', 'matKhau', 'xacNhanMatKhau']);
  const email = String(b.email).trim().toLowerCase();
  const sdt = String(b.soDienThoai).trim();
  const hoTen = String(b.hoTen).trim();
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Email không đúng định dạng');
  if (!SDT_RE.test(sdt)) throw new HttpError(400, 'Số điện thoại phải gồm đúng 10 chữ số, bắt đầu bằng 0');
  if (!MATKHAU_RE.test(b.matKhau)) throw new HttpError(400, 'Mật khẩu tối thiểu 8 ký tự, có cả chữ và số');
  if (b.matKhau !== b.xacNhanMatKhau) throw new HttpError(400, 'Xác nhận mật khẩu không khớp');
  if (!b.dongYDieuKhoan) throw new HttpError(400, 'Bạn cần đồng ý điều khoản xử lý dữ liệu cá nhân (Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15)');

  const [[trungEmail]] = await pool.query(`SELECT IDNguoiDung FROM NguoiDung WHERE Email = ?`, [email]);
  if (trungEmail) throw new HttpError(409, 'Email đã được sử dụng');
  const [[trungSdt]] = await pool.query(`SELECT IDNguoiDung FROM NguoiDung WHERE SoDienThoai = ?`, [sdt]);
  if (trungSdt) throw new HttpError(409, 'Số điện thoại đã được sử dụng');

  // Số điện thoại trùng hồ sơ do Sale tạo hộ (chưa có tài khoản) => xác thực OTP rồi gắn hồ sơ cũ
  const [[hoSoCu]] = await pool.query(
    `SELECT IDKhachHang FROM KhachHang WHERE SoDienThoai = ? AND IDNguoiDung IS NULL`, [sdt]
  );
  if (hoSoCu) {
    const saved = otpStore.get(sdt);
    if (!b.otp) {
      const otp = String(crypto.randomInt(100000, 1000000));
      otpStore.set(sdt, { otp, het: Date.now() + 5 * 60000 });
      console.log(`[otp] Mã OTP giả lập cho ${sdt}: ${otp}`);
      return res.status(202).json({
        canOtp: true,
        message: 'Số điện thoại đã có hồ sơ tại studio. Vui lòng nhập mã OTP gửi tới số điện thoại để liên kết hồ sơ.',
        ...(config.demoMode ? { otpDemo: otp } : {}),
      });
    }
    if (!saved || saved.het < Date.now() || saved.otp !== String(b.otp).trim()) {
      throw new HttpError(400, 'Mã OTP không đúng hoặc đã hết hạn');
    }
    otpStore.delete(sdt);
  }

  const hash = await bcrypt.hash(b.matKhau, 10);
  const idNguoiDung = await withTransaction(async (conn) => {
    const [r] = await conn.query(
      `INSERT INTO NguoiDung (Email, SoDienThoai, MatKhauHash, VaiTro) VALUES (?, ?, ?, 'KhachHang')`,
      [email, sdt, hash]
    );
    if (hoSoCu) {
      await conn.query(
        `UPDATE KhachHang SET IDNguoiDung = ?, Email = COALESCE(Email, ?), NgayDongY = NOW() WHERE IDKhachHang = ?`,
        [r.insertId, email, hoSoCu.IDKhachHang]
      );
    } else {
      await conn.query(
        `INSERT INTO KhachHang (IDNguoiDung, HoTen, SoDienThoai, Email, NguonKhach, NgayDongY)
         VALUES (?, ?, ?, ?, 'Website', NOW())`,
        [r.insertId, hoTen, sdt, email]
      );
    }
    return r.insertId;
  });
  const [[user]] = await pool.query(`SELECT * FROM NguoiDung WHERE IDNguoiDung = ?`, [idNguoiDung]);
  res.status(201).json({ ...(await dangNhapThanhCong(user)), lienKetHoSoCu: !!hoSoCu });
}));

// ---------------------------------------------------------------- XL01 Quên mật khẩu
router.post('/quen-mat-khau', asyncHandler(async (req, res) => {
  required(req.body, ['email']);
  const email = String(req.body.email).trim().toLowerCase();
  const [[user]] = await pool.query(`SELECT * FROM NguoiDung WHERE Email = ? AND TrangThai = 'HoatDong'`, [email]);
  // Luôn trả cùng thông báo để không lộ email nào đã đăng ký
  if (user) {
    const link = `${config.appUrl}/dat-mat-khau?token=${createActionToken(user, 'reset')}`;
    await sendMail({
      to: email,
      subject: 'Đặt lại mật khẩu T-Stamp Studio',
      html: khungEmail('Đặt lại mật khẩu',
        `<p>Bấm vào nút dưới đây để đặt mật khẩu mới. Đường dẫn chỉ dùng một lần và hết hạn sau <b>15 phút</b>.</p>
         <p><a href="${link}" style="background:#b08d57;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Đặt mật khẩu mới</a></p>`),
    });
  }
  res.json({ message: 'Nếu email tồn tại trong hệ thống, đường dẫn đặt lại mật khẩu đã được gửi.' });
}));

// Kiểm tra token (để giao diện hiển thị đúng tiêu đề)
router.get('/kiem-tra-token', asyncHandler(async (req, res) => {
  const p = verifyActionToken(String(req.query.token || ''));
  if (!p) throw new HttpError(400, 'Đường dẫn không hợp lệ hoặc đã hết hạn');
  const [[user]] = await pool.query(`SELECT Email, MatKhauHash FROM NguoiDung WHERE IDNguoiDung = ?`, [p.id]);
  if (!user || !matchesFingerprint(p, user.MatKhauHash)) throw new HttpError(400, 'Đường dẫn đã được sử dụng');
  res.json({ email: user.Email, mucDich: p.purpose });
}));

// Đặt mật khẩu từ đường dẫn kích hoạt (nhân viên mới) hoặc đặt lại mật khẩu
router.post('/dat-mat-khau', asyncHandler(async (req, res) => {
  required(req.body, ['token', 'matKhau']);
  const p = verifyActionToken(String(req.body.token));
  if (!p) throw new HttpError(400, 'Đường dẫn không hợp lệ hoặc đã hết hạn');
  if (!MATKHAU_RE.test(req.body.matKhau)) throw new HttpError(400, 'Mật khẩu tối thiểu 8 ký tự, có cả chữ và số');
  const [[user]] = await pool.query(`SELECT * FROM NguoiDung WHERE IDNguoiDung = ?`, [p.id]);
  if (!user || !matchesFingerprint(p, user.MatKhauHash)) throw new HttpError(400, 'Đường dẫn đã được sử dụng');
  if (user.TrangThai !== 'HoatDong') throw new HttpError(403, 'Tài khoản đã bị vô hiệu hóa');
  const hash = await bcrypt.hash(req.body.matKhau, 10);
  await pool.query(`UPDATE NguoiDung SET MatKhauHash = ?, SoLanSaiMatKhau = 0, KhoaDen = NULL WHERE IDNguoiDung = ?`, [hash, user.IDNguoiDung]);
  res.json({ message: 'Đặt mật khẩu thành công, bạn có thể đăng nhập.' });
}));

// Đổi mật khẩu khi đang đăng nhập
router.post('/doi-mat-khau', authenticate, asyncHandler(async (req, res) => {
  required(req.body, ['matKhauCu', 'matKhauMoi']);
  const [[user]] = await pool.query(`SELECT * FROM NguoiDung WHERE IDNguoiDung = ?`, [req.user.id]);
  if (!(await bcrypt.compare(req.body.matKhauCu, user.MatKhauHash))) throw new HttpError(400, 'Mật khẩu hiện tại không đúng');
  if (!MATKHAU_RE.test(req.body.matKhauMoi)) throw new HttpError(400, 'Mật khẩu tối thiểu 8 ký tự, có cả chữ và số');
  await pool.query(`UPDATE NguoiDung SET MatKhauHash = ? WHERE IDNguoiDung = ?`, [await bcrypt.hash(req.body.matKhauMoi, 10), user.IDNguoiDung]);
  res.json({ message: 'Đã đổi mật khẩu' });
}));

export default router;
