// Dữ liệu mẫu – tự nạp khi CSDL còn trống (lần chạy đầu tiên).
// Mọi tài khoản demo dùng chung mật khẩu DEMO_PASSWORD, đuôi email @tstamp.test.
import bcrypt from 'bcryptjs';
import { pool, withTransaction } from './db.js';

export const DEMO_PASSWORD = 'Tstamp@2026';

const NHAN_VIEN = [
  { email: 'quanly@tstamp.test', sdt: '0901000001', hoTen: 'Nguyễn Minh Quân', boPhan: 'QuanLy' },
  { email: 'sale@tstamp.test', sdt: '0901000002', hoTen: 'Trần Thu Hà', boPhan: 'Sale' },
  { email: 'sale2@tstamp.test', sdt: '0901000003', hoTen: 'Lê Hoàng Yến', boPhan: 'Sale' },
  { email: 'nhiepanh@tstamp.test', sdt: '0901000004', hoTen: 'Phạm Đức Anh', boPhan: 'NhiepAnh' },
  { email: 'nhiepanh2@tstamp.test', sdt: '0901000005', hoTen: 'Võ Thành Long', boPhan: 'NhiepAnh' },
  { email: 'hauky@tstamp.test', sdt: '0901000006', hoTen: 'Đặng Bảo Ngọc', boPhan: 'HauKy' },
  { email: 'hauky2@tstamp.test', sdt: '0901000007', hoTen: 'Huỳnh Gia Khang', boPhan: 'HauKy' },
];

const KHACH_HANG = [
  { email: 'khach@tstamp.test', sdt: '0912000001', hoTen: 'Lý Thanh Tùng', nguon: 'Website', ghiChu: 'Cặp đôi chụp cưới, thích phong cách Hàn Quốc' },
  { email: 'khach2@tstamp.test', sdt: '0912000002', hoTen: 'Ngô Mỹ Linh', nguon: 'Facebook', ghiChu: 'Lớp trưởng 12A1, đặt kỷ yếu tập thể' },
  { email: 'khach3@tstamp.test', sdt: '0912000003', hoTen: 'Bùi Quốc Huy', nguon: 'Zalo', ghiChu: null },
  { email: 'khach4@tstamp.test', sdt: '0912000004', hoTen: 'Mai Phương Thảo', nguon: 'Website', ghiChu: 'Thành viên lớp 12A1' },
];

// Hồ sơ do Sale tạo hộ, chưa có tài khoản – dùng để demo đăng ký có OTP liên kết hồ sơ cũ
const KHACH_CHUA_TAI_KHOAN = [
  { sdt: '0912000099', hoTen: 'Đỗ Hải Yến', nguon: 'DienThoai', ghiChu: 'Gọi điện hỏi gói cưới VIP, hẹn đến studio xem mẫu' },
];

const GOI = [
  ['Cưới Tiêu chuẩn', 'Cuoi', 'Chụp trong studio, 2 bộ trang phục, album 30x30 cm.', 12000000, 240, 1, 40, 20, 2, 14, 30],
  ['Cưới VIP Studio + Ngoại cảnh', 'Cuoi', '2 buổi chụp: studio và ngoại cảnh, 4 bộ trang phục, album 30x30 cm và album mini.', 25000000, 300, 2, 80, 30, 3, 21, 30],
  ['Kỷ yếu cá nhân', 'KyYeuCaNhan', 'Chụp cá nhân với áo dài/đồng phục, album 20x20 cm.', 1500000, 90, 1, 15, 10, 2, 7, 50],
  ['Kỷ yếu tập thể (lớp)', 'KyYeuTapThe', 'Chụp cả lớp tại trường hoặc ngoại cảnh, mỗi thành viên tự chọn ảnh.', 8000000, 240, 1, 60, 24, 2, 14, 30],
  ['Gia đình', 'Khac', 'Chụp gia đình trong studio, ảnh phóng 40x60 cm.', 3500000, 120, 1, 20, 12, 2, 7, 50],
  ['Cưới Mini (ngừng bán)', 'Cuoi', 'Gói cũ đã ẩn khỏi bảng giá, giữ lại cho các đơn cũ.', 8000000, 180, 1, 25, 16, 1, 10, 30, 'An'],
];

const PHU_TRO = [
  ['Trang điểm cô dâu', 'TrangDiem', 1500000, 'lần'],
  ['Thuê váy cưới cao cấp', 'TrangPhuc', 2000000, 'bộ'],
  ['Thêm 1 ảnh chỉnh sửa', 'AnhThem', 100000, 'ảnh'],
  ['Thêm 1 trang album', 'TrangThem', 150000, 'trang'],
  ['Thêm 1 lần sửa layout', 'LanSuaThem', 300000, 'lần'],
  ['In thêm album mini 15x15', 'InThem', 800000, 'cuốn'],
];

const PHONG = [
  ['Phòng A – Vintage', 'HoatDong'],
  ['Phòng B – Hàn Quốc', 'HoatDong'],
  ['Phòng C – Kỷ yếu (rộng)', 'HoatDong'],
  ['Phòng D – Tối giản', 'BaoTri'],
];

export async function seedIfEmpty() {
  const [[{ n }]] = await pool.query(`SELECT COUNT(*) AS n FROM NguoiDung`);
  if (n > 0) return false;
  console.log('[seed] CSDL trống – đang nạp dữ liệu mẫu ...');
  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);

  await withTransaction(async (conn) => {
    for (const nv of NHAN_VIEN) {
      const [r] = await conn.query(
        `INSERT INTO NguoiDung (Email, SoDienThoai, MatKhauHash, VaiTro) VALUES (?, ?, ?, ?)`,
        [nv.email, nv.sdt, hash, nv.boPhan]
      );
      await conn.query(`INSERT INTO NhanVien (IDNguoiDung, HoTen, BoPhan) VALUES (?, ?, ?)`, [r.insertId, nv.hoTen, nv.boPhan]);
    }
    for (const kh of KHACH_HANG) {
      const [r] = await conn.query(
        `INSERT INTO NguoiDung (Email, SoDienThoai, MatKhauHash, VaiTro) VALUES (?, ?, ?, 'KhachHang')`,
        [kh.email, kh.sdt, hash]
      );
      await conn.query(
        `INSERT INTO KhachHang (IDNguoiDung, HoTen, SoDienThoai, Email, NguonKhach, NgayDongY, GhiChu)
         VALUES (?, ?, ?, ?, ?, NOW(), ?)`,
        [r.insertId, kh.hoTen, kh.sdt, kh.email, kh.nguon, kh.ghiChu]
      );
    }
    for (const kh of KHACH_CHUA_TAI_KHOAN) {
      await conn.query(
        `INSERT INTO KhachHang (HoTen, SoDienThoai, NguonKhach, NgayDongY, GhiChu) VALUES (?, ?, ?, NOW(), ?)`,
        [kh.hoTen, kh.sdt, kh.nguon, kh.ghiChu]
      );
    }
    for (const g of GOI) {
      const [ten, loai, moTa, gia, phut, buoi, anh, trang, sua, ngayHK, coc, trangThai = 'HoatDong'] = g;
      await conn.query(
        `INSERT INTO GoiDichVu (TenGoi, LoaiGoi, MoTa, GiaTien, ThoiLuongPhut, SoBuoiChup, SoAnhChinhSua,
                                SoTrangAlbum, SoLanSuaToiDa, SoNgayHauKy, PhanTramCoc, TrangThai)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [ten, loai, moTa, gia, phut, buoi, anh, trang, sua, ngayHK, coc, trangThai]
      );
    }
    for (const [ten, loai, gia, dvt] of PHU_TRO) {
      await conn.query(`INSERT INTO DichVuPhuTro (TenDichVu, LoaiPhuTro, DonGia, DonViTinh) VALUES (?, ?, ?, ?)`, [ten, loai, gia, dvt]);
    }
    for (const [ten, tt] of PHONG) {
      await conn.query(`INSERT INTO PhongChup (TenPhong, TrangThai) VALUES (?, ?)`, [ten, tt]);
    }
  });
  // Đợt 2–5 sẽ bổ sung: đơn hàng ở mọi trạng thái, buổi chụp, ảnh, album, thanh toán…
  console.log(`[seed] Xong. Mật khẩu chung cho tài khoản demo: ${DEMO_PASSWORD}`);
  return true;
}
