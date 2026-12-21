// XL23 – Phân quyền và quản lý tài khoản nhân viên (chỉ Quản lý studio)
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import { pool, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticate, allow } from '../middleware/auth.js';
import { HttpError, asyncHandler, required, EMAIL_RE, SDT_RE, VAI_TRO_NHAN_VIEN } from '../utils.js';
import { createActionToken } from '../services/actionToken.js';
import { sendMail, khungEmail } from '../services/mail.js';

const router = Router();
router.use(authenticate, allow('QuanLy'));

const TEN_BO_PHAN = { QuanLy: 'Quản lý studio', Sale: 'Sale', NhiepAnh: 'Nhiếp ảnh viên', HauKy: 'Hậu kỳ' };

// Đếm công việc chưa xong của nhân viên (buổi chụp chưa hoàn thành, album chưa xuất file)
async function congViecDangLam(idNhanVien, conn = pool) {
  const [[r]] = await conn.query(
    `SELECT
       (SELECT COUNT(*) FROM PhanCongChup pc JOIN BuoiChup b ON b.IDBuoiChup = pc.IDBuoiChup
         WHERE pc.IDNhanVien = ? AND b.TrangThai IN ('ChoXepLich','DaXepLich','DangChup')) AS BuoiChup,
       (SELECT COUNT(*) FROM Album a WHERE a.IDNhanVienHauKy = ? AND a.TrangThai <> 'DaXuatFile') AS Album`,
    [idNhanVien, idNhanVien]
  );
  return { buoiChup: Number(r.BuoiChup), album: Number(r.Album) };
}

router.get('/', asyncHandler(async (_req, res) => {
  const [rows] = await pool.query(
    `SELECT nv.IDNhanVien, nv.HoTen, nv.BoPhan, nv.TrangThai AS TrangThaiLamViec,
            nd.IDNguoiDung, nd.Email, nd.SoDienThoai, nd.VaiTro, nd.TrangThai, nd.NgayTao,
            (SELECT COUNT(*) FROM PhanCongChup pc JOIN BuoiChup b ON b.IDBuoiChup = pc.IDBuoiChup
              WHERE pc.IDNhanVien = nv.IDNhanVien AND b.TrangThai IN ('ChoXepLich','DaXepLich','DangChup')) AS BuoiChupDangLam,
            (SELECT COUNT(*) FROM Album a WHERE a.IDNhanVienHauKy = nv.IDNhanVien AND a.TrangThai <> 'DaXuatFile') AS AlbumDangLam
       FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
      ORDER BY nd.TrangThai, FIELD(nv.BoPhan,'QuanLy','Sale','NhiepAnh','HauKy'), nv.HoTen`
  );
  res.json(rows);
}));

// Cấp tài khoản nhân viên mới: hệ thống gửi email kích hoạt (hiệu lực 24 giờ), nhân viên tự đặt mật khẩu
router.post('/', asyncHandler(async (req, res) => {
  const b = req.body;
  required(b, ['hoTen', 'email', 'soDienThoai', 'boPhan']);
  const email = String(b.email).trim().toLowerCase();
  const sdt = String(b.soDienThoai).trim();
  if (!EMAIL_RE.test(email)) throw new HttpError(400, 'Email không đúng định dạng');
  if (!SDT_RE.test(sdt)) throw new HttpError(400, 'Số điện thoại phải gồm đúng 10 chữ số, bắt đầu bằng 0');
  if (!VAI_TRO_NHAN_VIEN.includes(b.boPhan)) throw new HttpError(400, 'Bộ phận không hợp lệ');
  const [[trung]] = await pool.query(`SELECT Email, SoDienThoai FROM NguoiDung WHERE Email = ? OR SoDienThoai = ?`, [email, sdt]);
  if (trung) throw new HttpError(409, trung.Email === email ? 'Email đã được sử dụng' : 'Số điện thoại đã được sử dụng');

  // Mật khẩu ngẫu nhiên tạm thời, không ai biết; nhân viên đặt mật khẩu qua email kích hoạt
  const hashTam = await bcrypt.hash(crypto.randomBytes(24).toString('hex'), 10);
  const id = await withTransaction(async (conn) => {
    const [r] = await conn.query(
      `INSERT INTO NguoiDung (Email, SoDienThoai, MatKhauHash, VaiTro) VALUES (?, ?, ?, ?)`,
      [email, sdt, hashTam, b.boPhan]
    );
    await conn.query(`INSERT INTO NhanVien (IDNguoiDung, HoTen, BoPhan) VALUES (?, ?, ?)`, [r.insertId, String(b.hoTen).trim(), b.boPhan]);
    return r.insertId;
  });
  const [[user]] = await pool.query(`SELECT * FROM NguoiDung WHERE IDNguoiDung = ?`, [id]);
  const link = `${config.appUrl}/dat-mat-khau?token=${createActionToken(user, 'activate')}`;
  await sendMail({
    to: email,
    subject: 'Kích hoạt tài khoản nhân viên T-Stamp Studio',
    html: khungEmail(`Chào ${b.hoTen},`,
      `<p>Quản lý studio đã cấp cho bạn tài khoản <b>${TEN_BO_PHAN[b.boPhan]}</b>.</p>
       <p>Bấm nút dưới đây để tự đặt mật khẩu. Đường dẫn có hiệu lực <b>24 giờ</b>.</p>
       <p><a href="${link}" style="background:#b08d57;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">Kích hoạt tài khoản</a></p>`),
  });
  res.status(201).json({
    message: `Đã cấp tài khoản và gửi email kích hoạt tới ${email}`,
    ...(config.demoMode ? { linkKichHoatDemo: link } : {}),
  });
}));

// Đổi vai trò – có hiệu lực từ lần đăng nhập kế tiếp
router.patch('/:id/vai-tro', asyncHandler(async (req, res) => {
  const { vaiTro } = req.body;
  if (!VAI_TRO_NHAN_VIEN.includes(vaiTro)) throw new HttpError(400, 'Vai trò không hợp lệ');
  const [[nv]] = await pool.query(`SELECT * FROM NhanVien WHERE IDNhanVien = ?`, [req.params.id]);
  if (!nv) throw new HttpError(404, 'Không tìm thấy nhân viên');
  if (nv.IDNhanVien === req.user.idNhanVien) throw new HttpError(400, 'Không thể tự đổi vai trò của chính mình');
  if (nv.BoPhan === vaiTro) return res.json({ message: 'Vai trò không thay đổi' });
  const viec = await congViecDangLam(nv.IDNhanVien);
  if ((nv.BoPhan === 'NhiepAnh' && viec.buoiChup) || (nv.BoPhan === 'HauKy' && viec.album)) {
    throw new HttpError(409, `Nhân viên còn ${viec.buoiChup} buổi chụp và ${viec.album} album đang làm. Hãy giao lại công việc trước khi đổi vai trò.`, viec);
  }
  await withTransaction(async (conn) => {
    await conn.query(`UPDATE NhanVien SET BoPhan = ? WHERE IDNhanVien = ?`, [vaiTro, nv.IDNhanVien]);
    await conn.query(`UPDATE NguoiDung SET VaiTro = ? WHERE IDNguoiDung = ?`, [vaiTro, nv.IDNguoiDung]);
  });
  res.json({ message: `Đã đổi vai trò thành ${TEN_BO_PHAN[vaiTro]}. Có hiệu lực từ lần đăng nhập kế tiếp.` });
}));

// Vô hiệu hóa (không xóa) – phải giao lại công việc trước
router.patch('/:id/vo-hieu-hoa', asyncHandler(async (req, res) => {
  const [[nv]] = await pool.query(`SELECT * FROM NhanVien WHERE IDNhanVien = ?`, [req.params.id]);
  if (!nv) throw new HttpError(404, 'Không tìm thấy nhân viên');
  if (nv.IDNhanVien === req.user.idNhanVien) throw new HttpError(400, 'Không thể tự vô hiệu hóa tài khoản của mình');
  const viec = await congViecDangLam(nv.IDNhanVien);
  if (viec.buoiChup || viec.album) {
    throw new HttpError(409, `Nhân viên còn ${viec.buoiChup} buổi chụp và ${viec.album} album chưa hoàn thành. Hãy giao lại công việc trước khi vô hiệu hóa.`, viec);
  }
  await withTransaction(async (conn) => {
    await conn.query(`UPDATE NhanVien SET TrangThai = 'NghiViec' WHERE IDNhanVien = ?`, [nv.IDNhanVien]);
    await conn.query(`UPDATE NguoiDung SET TrangThai = 'VoHieuHoa' WHERE IDNguoiDung = ?`, [nv.IDNguoiDung]);
  });
  res.json({ message: `Đã vô hiệu hóa tài khoản ${nv.HoTen}. Lịch sử công việc được giữ nguyên.` });
}));

router.patch('/:id/kich-hoat-lai', asyncHandler(async (req, res) => {
  const [[nv]] = await pool.query(`SELECT * FROM NhanVien WHERE IDNhanVien = ?`, [req.params.id]);
  if (!nv) throw new HttpError(404, 'Không tìm thấy nhân viên');
  await withTransaction(async (conn) => {
    await conn.query(`UPDATE NhanVien SET TrangThai = 'DangLam' WHERE IDNhanVien = ?`, [nv.IDNhanVien]);
    await conn.query(`UPDATE NguoiDung SET TrangThai = 'HoatDong' WHERE IDNguoiDung = ?`, [nv.IDNguoiDung]);
  });
  res.json({ message: `Đã kích hoạt lại tài khoản ${nv.HoTen}` });
}));

export default router;
