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
  await seedDonHangMau();
  console.log(`[seed] Xong. Mật khẩu chung cho tài khoản demo: ${DEMO_PASSWORD}`);
  return true;
}

// ---------------------------------------------------------------- Đơn hàng mẫu (đợt 2)
// Ngày giờ tính tương đối so với lúc nạp dữ liệu để luôn là lịch trong tương lai.
// Đợt 3–5 sẽ bổ sung đơn ở các trạng thái Đã chụp → Hoàn thành.
const pad2 = (n) => String(n).padStart(2, '0');
const ngayGio = (soNgay, gio, phut = 0) => {
  const d = new Date(Date.now() + Math.trunc(soNgay) * 86400000);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(gio)}:${pad2(phut)}:00`;
};
const LUONG = ['ChoCoc', 'DaCoc', 'DaXepLich', 'DaChup', 'DangHauKy', 'ChoDuyetLayout', 'ChoTatToan', 'DangIn', 'HoanThanh'];

async function seedDonHangMau() {
  const anhCanTao = [];
  const phienCanTao = [];
  const albumCanTao = [];
  const id = async (conn, sql, p) => (await conn.query(sql, p))[0][0];
  await withTransaction(async (conn) => {
    const kh = async (email) => (await id(conn, `SELECT IDKhachHang, IDNguoiDung FROM KhachHang WHERE Email = ?`, [email]));
    const nv = async (email) => (await id(conn, `SELECT nv.IDNhanVien, nv.IDNguoiDung FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung WHERE nd.Email = ?`, [email]));
    const goi = async (ten) => id(conn, `SELECT * FROM GoiDichVu WHERE TenGoi = ?`, [ten]);
    const [k1, k2, k3, k4] = [await kh('khach@tstamp.test'), await kh('khach2@tstamp.test'), await kh('khach3@tstamp.test'), await kh('khach4@tstamp.test')];
    const [ql, sale, sale2, na1, na2] = [await nv('quanly@tstamp.test'), await nv('sale@tstamp.test'), await nv('sale2@tstamp.test'), await nv('nhiepanh@tstamp.test'), await nv('nhiepanh2@tstamp.test')];
    let stt = 0;

    async function taoDon({ khach, tenGoi, trangThai, nhanVienTao = null, buoi, phuTro = [], thanhToan = [], phanCong = [], ngayTaoTruoc = 1, lyDoHuy = null, giuChoPhut = null, ghiChu = null, portfolio = false }) {
      const g = await goi(tenGoi);
      stt += 1;
      const ma = `TS-${new Date().getFullYear()}-${String(stt).padStart(5, '0')}`;
      const maMoi = g.LoaiGoi === 'KyYeuTapThe' ? `LOP12A${stt}` : null;
      const [r] = await conn.query(
        `INSERT INTO DonHang (MaDonHang, MaMoi, IDKhachHang, IDGoi, IDNhanVienTao, GiaGoi, TrangThai, HanGiuCho, NgayTao, ChoPhepPortfolio, LyDoHuy, GhiChu)
         VALUES (?, ?, ?, ?, ?, ?, ?, ${giuChoPhut === null ? 'NULL' : `DATE_ADD(NOW(), INTERVAL ${giuChoPhut} MINUTE)`},
                 DATE_SUB(NOW(), INTERVAL ? HOUR), ?, ?, ?)`,
        [ma, maMoi, khach.IDKhachHang, g.IDGoi, nhanVienTao?.IDNhanVien || null, g.GiaTien, trangThai, ngayTaoTruoc * 24, portfolio, lyDoHuy, ghiChu]
      );
      const idDon = r.insertId;
      if (maMoi) await conn.query(`INSERT INTO ThanhVienDonHang VALUES (?, ?, TRUE)`, [idDon, khach.IDKhachHang]);
      for (const p of phuTro) {
        const dv = await id(conn, `SELECT * FROM DichVuPhuTro WHERE TenDichVu = ?`, [p.ten]);
        await conn.query(`INSERT INTO ChiTietPhuTro VALUES (?, ?, ?, ?)`, [idDon, dv.IDDichVuPT, p.soLuong, dv.DonGia]);
      }
      const dsBuoi = [];
      for (const [i, b] of buoi.entries()) {
        const batDau = ngayGio(b.soNgay, b.gio, b.phut || 0);
        const [rb] = await conn.query(
          `INSERT INTO BuoiChup (IDDonHang, IDPhong, DiaDiem, BatDau, KetThuc, PhutDiChuyen, TrangThai, IDQuanLyDieuPhoi)
           VALUES (?, ?, ?, ?, DATE_ADD(?, INTERVAL ? MINUTE), ?, ?, ?)`,
          [idDon, b.phong || null, b.diaDiem || null, batDau, batDau, g.ThoiLuongPhut, b.diChuyen || 0,
            b.trangThai || (trangThai === 'DaHuy' ? 'Huy' : phanCong[i] ? 'DaXepLich' : 'ChoXepLich'), phanCong[i] ? ql.IDNhanVien : null]
        );
        dsBuoi.push(rb.insertId);
        if (b.trangThai === 'HoanThanh') await conn.query(`UPDATE BuoiChup SET NgayGuiAnh = KetThuc WHERE IDBuoiChup = ?`, [rb.insertId]);
        if (b.ghiChu) await conn.query(`UPDATE BuoiChup SET GhiChuPhatSinh = ? WHERE IDBuoiChup = ?`, [b.ghiChu, rb.insertId]);
        if (phanCong[i]) {
          for (const [j, n] of phanCong[i].entries()) {
            await conn.query(`INSERT INTO PhanCongChup VALUES (?, ?, ?)`, [rb.insertId, n.IDNhanVien, j === 0 ? 'ThoChinh' : 'ThoPhu']);
            await conn.query(
              `INSERT INTO ThongBao (IDNhanVien, IDDonHang, LoaiThongBao, Kenh, MocKichHoat, TieuDe, NoiDung, TrangThai, ThoiGianGui)
               VALUES (?, ?, 'GiaoViec', 'App', ?, ?, ?, 'DaGui', NOW())`,
              [n.IDNhanVien, idDon, `B${rb.insertId}:${n.IDNhanVien}`, `Lịch chụp mới – đơn ${ma}`, `Bạn được phân công buổi chụp ${batDau.slice(0, 16)}.`]
            );
          }
        }
      }
      for (const t of thanhToan) {
        await conn.query(
          `INSERT INTO ThanhToan (IDDonHang, LoaiThanhToan, SoTien, PhuongThuc, MaGiaoDichCong, TrangThai, IDNhanVienGhiNhan, ThoiGian)
           VALUES (?, ?, ?, ?, ?, 'ThanhCong', ?, DATE_SUB(NOW(), INTERVAL ? HOUR))`,
          [idDon, t.loai, t.soTien, t.phuongThuc, t.phuongThuc === 'CongThanhToan' ? `SEED${idDon}${t.loai}` : null,
            t.phuongThuc === 'CongThanhToan' ? null : (t.nguoiThu || sale).IDNhanVien, ngayTaoTruoc * 24 - 1]
        );
      }
      // Lịch sử trạng thái theo luồng
      const nguoi = { ChoCoc: nhanVienTao?.IDNguoiDung || khach.IDNguoiDung, DaCoc: null, DaXepLich: ql.IDNguoiDung };
      const den = trangThai === 'DaHuy' ? ['ChoCoc'] : LUONG.slice(0, LUONG.indexOf(trangThai) + 1);
      let truoc = null;
      for (const [i, tt] of [...den, ...(trangThai === 'DaHuy' ? ['DaHuy'] : [])].entries()) {
        await conn.query(
          `INSERT INTO LichSuTrangThai (IDDonHang, TrangThaiCu, TrangThaiMoi, IDNguoiThucHien, ThoiGian)
           VALUES (?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL ? MINUTE))`,
          [idDon, truoc, tt, nguoi[tt] ?? null, Math.max(1, ngayTaoTruoc * 24 * 60 - i * 40)]
        );
        await conn.query(
          `INSERT IGNORE INTO ThongBao (IDKhachHang, IDDonHang, LoaiThongBao, Kenh, MocKichHoat, TieuDe, NoiDung, TrangThai, ThoiGianGui, DaDoc)
           VALUES (?, ?, 'DoiTrangThai', 'App', ?, ?, ?, 'DaGui', NOW(), TRUE)`,
          [khach.IDKhachHang, idDon, `${idDon}:${tt}`, `Đơn ${ma}: cập nhật trạng thái`, `Đơn ${ma} chuyển sang trạng thái mới.`]
        );
        truoc = tt;
      }
      return { idDon, dsBuoi };
    }

    // 1. Cưới tiêu chuẩn – đã cọc qua cổng, đã xếp lịch (phòng B, thợ chính Đức Anh)
    await taoDon({ khach: k1, tenGoi: 'Cưới Tiêu chuẩn', trangThai: 'DaXepLich', ngayTaoTruoc: 6, portfolio: true,
      ghiChu: 'Muốn concept Hàn Quốc tông trắng kem',
      phuTro: [{ ten: 'Trang điểm cô dâu', soLuong: 1 }, { ten: 'Thuê váy cưới cao cấp', soLuong: 1 }],
      buoi: [{ soNgay: 5, gio: 9, phong: 2 }], phanCong: [[na1, na2]],
      thanhToan: [{ loai: 'Coc', soTien: 4650000, phuongThuc: 'CongThanhToan' }] });
    // 2. Cưới VIP 2 buổi – Sale tạo hộ, đã cọc tiền mặt, mới xếp 1/2 buổi
    await taoDon({ khach: k3, tenGoi: 'Cưới VIP Studio + Ngoại cảnh', trangThai: 'DaCoc', nhanVienTao: sale2, ngayTaoTruoc: 3,
      buoi: [{ soNgay: 9, gio: 8, phong: 1 }, { soNgay: 12, gio: 14, diaDiem: 'Phố đi bộ Nguyễn Huệ, Quận 1', diChuyen: 45 }],
      phanCong: [[na2]],
      thanhToan: [{ loai: 'Coc', soTien: 7500000, phuongThuc: 'TienMat', nguoiThu: sale2 }] });
    // 3. Kỷ yếu cá nhân – đã cọc chuyển khoản, chờ xếp lịch
    await taoDon({ khach: k4, tenGoi: 'Kỷ yếu cá nhân', trangThai: 'DaCoc', ngayTaoTruoc: 2,
      buoi: [{ soNgay: 3, gio: 14 }], thanhToan: [{ loai: 'Coc', soTien: 750000, phuongThuc: 'ChuyenKhoan' }] });
    // 4. Kỷ yếu tập thể – đang giữ chỗ, chờ cọc (còn 25 phút)
    await taoDon({ khach: k2, tenGoi: 'Kỷ yếu tập thể (lớp)', trangThai: 'ChoCoc', ngayTaoTruoc: 0.003, giuChoPhut: 25,
      ghiChu: 'Lớp 12A1 THPT Lê Quý Đôn, 38 học sinh',
      buoi: [{ soNgay: 7, gio: 8, diaDiem: 'Trường THPT Lê Quý Đôn, Quận 3', diChuyen: 30 }] });
    // 5. Gia đình – đã hủy do quá hạn giữ chỗ
    await taoDon({ khach: k4, tenGoi: 'Gia đình', trangThai: 'DaHuy', ngayTaoTruoc: 4, lyDoHuy: 'Quá hạn giữ chỗ 30 phút chưa đặt cọc',
      buoi: [{ soNgay: 2, gio: 16 }] });

    // ---- Đợt 3: chụp ảnh, tải ảnh, chọn ảnh ----
    const sau15 = new Date(Date.now() + 15 * 60000);
    // 6. Gia đình – buổi chụp HÔM NAY (15 phút nữa), nhiếp ảnh viên có thể bấm "Bắt đầu" ngay để demo XL14/XL15
    await taoDon({ khach: k3, tenGoi: 'Gia đình', trangThai: 'DaXepLich', ngayTaoTruoc: 5, ghiChu: 'Gia đình 5 người, có bé 3 tuổi',
      buoi: [{ soNgay: 0, gio: sau15.getHours(), phut: sau15.getMinutes() - (sau15.getMinutes() % 5), phong: 3 }], phanCong: [[na1]],
      thanhToan: [{ loai: 'Coc', soTien: 1750000, phuongThuc: 'TienMat' }] });
    // 7. Kỷ yếu cá nhân – đã chụp 3 ngày trước, 24 ảnh, khách đang chọn (đã chọn 5/15), có 1 phụ phí chờ duyệt
    const g7 = await taoDon({ khach: k1, tenGoi: 'Kỷ yếu cá nhân', trangThai: 'DaChup', ngayTaoTruoc: 10,
      buoi: [{ soNgay: -3, gio: 9, phong: 3, trangThai: 'HoanThanh', ghiChu: 'Khách đến trễ 30 phút, chụp bù giờ' }], phanCong: [[na1]],
      thanhToan: [{ loai: 'Coc', soTien: 750000, phuongThuc: 'CongThanhToan' }] });
    anhCanTao.push({ idBuoi: g7.dsBuoi[0], soAnh: 24, idNhanVien: na1.IDNhanVien, tienTo: 'KYCN' });
    await conn.query(`INSERT INTO PhuPhi (IDDonHang, IDBuoiChup, LyDo, SoTien) VALUES (?, ?, 'Bù giờ 30 phút do khách đến trễ', 200000)`, [g7.idDon, g7.dsBuoi[0]]);
    phienCanTao.push({ idDon: g7.idDon, idKhachHang: k1.IDKhachHang, hanMuc: 15, chon: 5, chot: false });
    // 8. Gia đình – đã chụp 6 ngày trước, khách đã chốt 18/20 ảnh, đơn Đang hậu kỳ, album chờ phân công
    const g8 = await taoDon({ khach: k2, tenGoi: 'Gia đình', trangThai: 'DangHauKy', ngayTaoTruoc: 14,
      buoi: [{ soNgay: -6, gio: 15, phong: 1, trangThai: 'HoanThanh' }], phanCong: [[na2]],
      thanhToan: [{ loai: 'Coc', soTien: 1750000, phuongThuc: 'ChuyenKhoan' }] });
    anhCanTao.push({ idBuoi: g8.dsBuoi[0], soAnh: 22, idNhanVien: na2.IDNhanVien, tienTo: 'GD' });
    phienCanTao.push({ idDon: g8.idDon, idKhachHang: k2.IDKhachHang, hanMuc: 20, chon: 18, chot: true });
    await conn.query(`INSERT INTO Album (IDDonHang, TenAlbum, SoTrangCamKet, SoLanSuaToiDa, Deadline) VALUES (?, 'Album Gia đình', 12, 2, DATE_ADD(CURDATE(), INTERVAL 6 DAY))`, [g8.idDon]);

    // ---- Đợt 4: album, ghim nhận xét, duyệt ----
    const [hk1] = [await nv('hauky@tstamp.test')];
    // 9. Kỷ yếu cá nhân – bản nháp v1 đang chờ khách duyệt (khách đã ghim 1 nhận xét, chưa gửi)
    const g9 = await taoDon({ khach: k1, tenGoi: 'Kỷ yếu cá nhân', trangThai: 'ChoDuyetLayout', ngayTaoTruoc: 18,
      buoi: [{ soNgay: -10, gio: 8, phong: 3, trangThai: 'HoanThanh' }], phanCong: [[na2]],
      thanhToan: [{ loai: 'Coc', soTien: 750000, phuongThuc: 'CongThanhToan' }] });
    anhCanTao.push({ idBuoi: g9.dsBuoi[0], soAnh: 18, idNhanVien: na2.IDNhanVien, tienTo: 'KY' });
    phienCanTao.push({ idDon: g9.idDon, idKhachHang: k1.IDKhachHang, hanMuc: 15, chon: 15, chot: true });
    albumCanTao.push({ idDon: g9.idDon, ten: 'Album Kỷ yếu', soTrang: 10, soSua: 2, daDung: 0, hk: hk1, trangThai: 'ChoDuyet', han: -2,
      phienBan: [{ trangThai: 'ChoDuyet', ghim: [[3, 0.3, 0.42, 'Ảnh này hơi tối, làm sáng giúp mình', 'Mo']] }], khach: k1 });
    // 10. Gia đình – khách đã yêu cầu sửa v1 (3 ghim), hậu kỳ cần xử lý check-list rồi tải v2
    const g10 = await taoDon({ khach: k3, tenGoi: 'Gia đình', trangThai: 'DangHauKy', ngayTaoTruoc: 20,
      buoi: [{ soNgay: -12, gio: 9, phong: 1, trangThai: 'HoanThanh' }], phanCong: [[na1]],
      thanhToan: [{ loai: 'Coc', soTien: 1750000, phuongThuc: 'TienMat' }] });
    anhCanTao.push({ idBuoi: g10.dsBuoi[0], soAnh: 22, idNhanVien: na1.IDNhanVien, tienTo: 'FAM' });
    phienCanTao.push({ idDon: g10.idDon, idKhachHang: k3.IDKhachHang, hanMuc: 20, chon: 20, chot: true });
    albumCanTao.push({ idDon: g10.idDon, ten: 'Album Gia đình', soTrang: 12, soSua: 2, daDung: 1, hk: hk1, trangThai: 'YeuCauSua', han: -4,
      phienBan: [{ trangThai: 'YeuCauSua', ghim: [
        [1, 0.5, 0.86, 'Đổi tên album thành "Gia đình Bùi – Xuân 2027"', 'Mo'],
        [2, 0.25, 0.5, 'Thay ảnh bên trái bằng ảnh cả nhà cười', 'Mo'],
        [5, 0.7, 0.3, 'Xóa giúp người đi đường phía sau', 'Mo']] }], khach: k3 });

    // ---- Đợt 5: tất toán, xuất file, bàn giao, đánh giá, hủy đơn ----
    const hk2 = await nv('hauky2@tstamp.test');
    const ky = (khach, trangThai, ngayTaoTruoc, soNgayChup, daTra) => taoDon({ khach, tenGoi: 'Kỷ yếu cá nhân', trangThai, ngayTaoTruoc,
      buoi: [{ soNgay: soNgayChup, gio: 9, phong: 3, trangThai: 'HoanThanh' }], phanCong: [[na1]],
      thanhToan: [{ loai: 'Coc', soTien: 750000, phuongThuc: 'CongThanhToan' }, ...(daTra ? [{ loai: 'ConLai', soTien: 750000, phuongThuc: 'ChuyenKhoan' }] : [])] });
    // 11. Album đã duyệt, khách chưa tất toán 750.000 đ (thanh toán qua cổng → hậu kỳ xuất file)
    const g11 = await ky(k4, 'ChoTatToan', 25, -15, false);
    // 12. Đã tất toán + xuất file, đang in → Sale bàn giao; khách tải ảnh thành phẩm
    const g12 = await ky(k2, 'DangIn', 28, -18, true);
    // 13. Hoàn thành, chưa đánh giá (khach@)
    const g13 = await ky(k1, 'HoanThanh', 40, -30, true);
    // 14. Hoàn thành, đánh giá 2 sao → Quản lý / CSKH liên hệ lại
    const g14 = await ky(k3, 'HoanThanh', 45, -35, true);
    for (const [g, k, so] of [[g11, k4, 'K11'], [g12, k2, 'K12'], [g13, k1, 'K13'], [g14, k3, 'K14']]) {
      anhCanTao.push({ idBuoi: g.dsBuoi[0], soAnh: 15, idNhanVien: na1.IDNhanVien, tienTo: so });
      phienCanTao.push({ idDon: g.idDon, idKhachHang: k.IDKhachHang, hanMuc: 15, chon: 15, chot: true });
    }
    albumCanTao.push({ idDon: g11.idDon, ten: 'Album Kỷ yếu', soTrang: 10, soSua: 2, daDung: 1, hk: hk2, trangThai: 'DaDuyet', han: -8, khach: k4,
      phienBan: [{ trangThai: 'YeuCauSua', ghim: [[4, 0.5, 0.5, 'Đổi ảnh khác giúp mình', 'DaXuLy']] }, { trangThai: 'DaDuyet', ghim: [] }] });
    albumCanTao.push({ idDon: g12.idDon, ten: 'Album Kỷ yếu', soTrang: 10, soSua: 2, daDung: 0, hk: hk2, trangThai: 'DaXuatFile', han: -10, khach: k2, xuatFile: true, phienBan: [{ trangThai: 'DaDuyet', ghim: [] }] });
    albumCanTao.push({ idDon: g13.idDon, ten: 'Album Kỷ yếu', soTrang: 10, soSua: 2, daDung: 0, hk: hk1, trangThai: 'DaXuatFile', han: -22, khach: k1, xuatFile: true, hoanThanh: 2, phienBan: [{ trangThai: 'DaDuyet', ghim: [] }] });
    albumCanTao.push({ idDon: g14.idDon, ten: 'Album Kỷ yếu', soTrang: 10, soSua: 2, daDung: 0, hk: hk2, trangThai: 'DaXuatFile', han: -27, khach: k3, xuatFile: true, hoanThanh: 10, tre: true,
      danhGia: [2, 'Giao album trễ hơn hẹn, ảnh in hơi tối'], phienBan: [{ trangThai: 'DaDuyet', ghim: [] }] });
    // 15. Đã chụp 50 ngày trước, khách không chọn ảnh, nhắc lần cuối 35 ngày trước → Quản lý có thể đóng bỏ ngang
    const g15 = await taoDon({ khach: k2, tenGoi: 'Gia đình', trangThai: 'DaChup', ngayTaoTruoc: 60,
      buoi: [{ soNgay: -50, gio: 10, phong: 1, trangThai: 'HoanThanh' }], phanCong: [[na2]],
      thanhToan: [{ loai: 'Coc', soTien: 1750000, phuongThuc: 'TienMat' }] });
    anhCanTao.push({ idBuoi: g15.dsBuoi[0], soAnh: 8, idNhanVien: na2.IDNhanVien, tienTo: 'BN' });
    phienCanTao.push({ idDon: g15.idDon, idKhachHang: k2.IDKhachHang, hanMuc: 20, chon: 0, chot: false });
    await conn.query(`UPDATE ThongBao SET ThoiGianGui = DATE_SUB(NOW(), INTERVAL 35 DAY) WHERE IDDonHang = ?`, [g15.idDon]);
    await conn.query(`INSERT INTO ThongBao (IDKhachHang, IDDonHang, LoaiThongBao, Kenh, MocKichHoat, TieuDe, NoiDung, TrangThai, ThoiGianGui)
                      VALUES (?, ?, 'NhacChonAnh', 'Zalo', ?, 'Nhắc chọn ảnh', 'Vui lòng chọn ảnh.', 'DaGui', DATE_SUB(NOW(), INTERVAL 35 DAY))`, [k2.IDKhachHang, g15.idDon, `${g15.idDon}:DaChup:9`]);
    // Đơn 2 (Cưới VIP, chụp sau 9 ngày): khách gửi yêu cầu hủy, chờ Quản lý xác nhận (mức hoàn 100%)
    await conn.query(`UPDATE DonHang SET YeuCauHuy = 'Cô dâu phải đi công tác nước ngoài đột xuất', NgayYeuCauHuy = DATE_SUB(NOW(), INTERVAL 2 HOUR) WHERE MaDonHang LIKE '%-00002'`);
  });

  // Ảnh mẫu: tạo file JPEG, ghi bản ghi Anh, tạo preview có watermark (ngoài transaction vì tác vụ đọc lại CSDL)
  const { ghi, doc } = await import('./services/storage.js');
  const { taoPreview } = await import('./services/anh.js');
  for (const a of anhCanTao) {
    const [[b]] = await pool.query(`SELECT IDDonHang FROM BuoiChup WHERE IDBuoiChup = ?`, [a.idBuoi]);
    for (let i = 1; i <= a.soAnh; i++) {
      const ten = `${a.tienTo}_${String(i).padStart(4, '0')}.jpg`;
      const key = `don/${b.IDDonHang}/buoi/${a.idBuoi}/goc/mau-${i}.jpg`;
      await ghi(key, await anhMau(i));
      const [r] = await pool.query(`INSERT INTO Anh (IDBuoiChup, TenFile, FileGocKey, IDNguoiUpload, NgayUpload) VALUES (?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL 2 DAY))`,
        [a.idBuoi, ten, key, a.idNhanVien]);
      await taoPreview(r.insertId);
    }
  }
  for (const p of phienCanTao) {
    const [r] = await pool.query(
      `INSERT INTO PhienChonAnh (IDDonHang, IDKhachHang, SoAnhDuocChon, TrangThai, ThoiGianChot) VALUES (?, ?, ?, ?, ${p.chot ? 'DATE_SUB(NOW(), INTERVAL 1 DAY)' : 'NULL'})`,
      [p.idDon, p.idKhachHang, p.hanMuc, p.chot ? 'DaChot' : 'DangChon']);
    const [anh] = await pool.query(
      `SELECT a.IDAnh FROM Anh a JOIN BuoiChup b ON b.IDBuoiChup = a.IDBuoiChup WHERE b.IDDonHang = ? ORDER BY a.TenFile LIMIT ?`, [p.idDon, p.chon]);
    for (const [i, { IDAnh }] of anh.entries()) {
      await pool.query(`INSERT INTO ChiTietChonAnh (IDPhienChon, IDAnh, GhiChu) VALUES (?, ?, ?)`,
        [r.insertId, IDAnh, i === 0 ? 'Làm sáng da, xóa mụn giúp mình' : null]);
    }
  }
  // Album có bản nháp: dàn trang mẫu từ ảnh đã chọn, đóng watermark bản xem, thêm ghim nhận xét
  const { dungTrangMau } = await import('./routes/album.js');
  const { banCoWatermark } = await import('./services/anh.js');
  for (const al of albumCanTao) {
    const [r] = await pool.query(
      `INSERT INTO Album (IDDonHang, TenAlbum, SoTrangCamKet, SoLanSuaToiDa, SoLanSuaDaDung, IDNhanVienHauKy, Deadline, TrangThai)
       VALUES (?, ?, ?, ?, ?, ?, DATE_ADD(CURDATE(), INTERVAL ? DAY), ?)`,
      [al.idDon, al.ten, al.soTrang, al.soSua, al.daDung, al.hk.IDNhanVien, al.han, al.trangThai]);
    const [anh] = await pool.query(
      `SELECT a.FileGocKey FROM ChiTietChonAnh c JOIN PhienChonAnh pc ON pc.IDPhienChon = c.IDPhienChon JOIN Anh a ON a.IDAnh = c.IDAnh
        WHERE pc.IDDonHang = ? ORDER BY a.TenFile`, [al.idDon]);
    for (const [v, pb] of al.phienBan.entries()) {
      // Bản v1 nộp trước hạn 1 ngày (album có cờ tre: nộp trễ 3 ngày); các bản sửa cách nhau 2 ngày, không vượt quá hiện tại
      const lech = (al.tre ? 3 : -1) + v * 2;
      const [rp] = await pool.query(
        `INSERT INTO PhienBanNhap (IDAlbum, SoPhienBan, TrangThai, IDNguoiUpload, NgayUpload)
         VALUES (?, ?, ?, ?, LEAST(DATE_SUB(NOW(), INTERVAL ? HOUR), DATE_ADD(DATE_SUB(CURDATE(), INTERVAL ? DAY), INTERVAL ? DAY) + INTERVAL 15 HOUR))`,
        [r.insertId, v + 1, pb.trangThai, al.hk.IDNhanVien, 2 * (al.phienBan.length - v), -al.han, lech]);
      const idTrang = {};
      for (let i = 1; i <= al.soTrang; i++) {
        const key = `don/${al.idDon}/album/${r.insertId}/nhap/mau-v${v + 1}-${i}.jpg`;
        const buf = await dungTrangMau({ i, tong: al.soTrang, tenAlbum: al.ten, phienBan: v + 1, anh });
        await ghi(key, buf);
        await ghi(key.replace('/nhap/', '/nhap-xem/'), await banCoWatermark(buf, 1600, false));
        const [rt] = await pool.query(`INSERT INTO TrangAlbum (IDPhienBan, SoTrang, FileKey) VALUES (?, ?, ?)`, [rp.insertId, i, key]);
        idTrang[i] = rt.insertId;
      }
      for (const [trang, x, y, noiDung, tt] of pb.ghim) {
        await pool.query(`INSERT INTO GhimNhanXet (IDTrang, IDNguoiTao, ToaDoX, ToaDoY, NoiDung, TrangThai, IDNguoiXuLy, ThoiGianXuLy) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [idTrang[trang], al.khach.IDNguoiDung, x, y, noiDung, tt, tt === 'Mo' ? null : al.hk.IDNhanVien, tt === 'Mo' ? null : new Date()]);
      }
    }
    if (['DaDuyet', 'DaXuatFile'].includes(al.trangThai)) await pool.query(`UPDATE Album SET NgayHoanThanh = DATE_SUB(NOW(), INTERVAL 5 DAY) WHERE IDAlbum = ?`, [r.insertId]);
    if (al.xuatFile) {
      // File in + ảnh thành phẩm như khi hậu kỳ bấm "Xuất file in"
      const { trangIn } = await import('./routes/hoanTat.js');
      const thuMuc = `don/${al.idDon}/album/${r.insertId}/in/`;
      const [ts] = await pool.query(`SELECT t.SoTrang, t.FileKey FROM TrangAlbum t JOIN PhienBanNhap p ON p.IDPhienBan = t.IDPhienBan WHERE p.IDAlbum = ? AND p.TrangThai = 'DaDuyet'`, [r.insertId]);
      for (const t of ts) await ghi(`${thuMuc}trang-${String(t.SoTrang).padStart(2, '0')}.jpg`, await trangIn(await doc(t.FileKey)));
      await pool.query(`UPDATE Album SET FileInAnKey = ?, IDNguoiXuatFile = ?, ThoiGianXuatFile = DATE_SUB(NOW(), INTERVAL 3 DAY) WHERE IDAlbum = ?`, [thuMuc, al.hk.IDNhanVien, r.insertId]);
      const [ds] = await pool.query(`SELECT a.IDAnh, a.FileGocKey FROM Anh a JOIN BuoiChup b ON b.IDBuoiChup = a.IDBuoiChup WHERE b.IDDonHang = ?`, [al.idDon]);
      for (const a of ds) {
        const key = a.FileGocKey.replace('/goc/', '/thanhpham/');
        await ghi(key, await doc(a.FileGocKey));
        await pool.query(`UPDATE Anh SET FileThanhPhamKey = ? WHERE IDAnh = ?`, [key, a.IDAnh]);
      }
    }
    if (al.hoanThanh) {
      await pool.query(`UPDATE DonHang SET NgayHoanThanh = DATE_SUB(NOW(), INTERVAL ? DAY), HanLuuTru = DATE_ADD(DATE_SUB(CURDATE(), INTERVAL ? DAY), INTERVAL 6 MONTH) WHERE IDDonHang = ?`, [al.hoanThanh, al.hoanThanh, al.idDon]);
      await pool.query(`UPDATE LichSuTrangThai SET ThoiGian = DATE_SUB(NOW(), INTERVAL ? DAY) WHERE IDDonHang = ? AND TrangThaiMoi = 'HoanThanh'`, [al.hoanThanh, al.idDon]);
      await pool.query(`UPDATE KhachHang SET DiemTichLuy = DiemTichLuy + 15 WHERE IDKhachHang = ?`, [al.khach.IDKhachHang]);
    }
    if (al.danhGia) {
      await pool.query(`INSERT INTO DanhGia (IDDonHang, IDKhachHang, SoSao, NoiDung, NgayTao) VALUES (?, ?, ?, ?, DATE_SUB(NOW(), INTERVAL 8 DAY))`, [al.idDon, al.khach.IDKhachHang, ...al.danhGia]);
    }
  }
}

// Ảnh mẫu thay cho ảnh chụp thật: nền chuyển màu, vệt sáng bokeh, khung chủ thể (tạo bằng sharp từ SVG)
const BANG_MAU = [['#f6d5c3', '#b9795b'], ['#c9d9e8', '#4d6e8f'], ['#f2e3b3', '#a3803a'], ['#d8e6d0', '#5f7f56'], ['#ead3e1', '#8c5577'], ['#e4dccf', '#6e6257']];
async function anhMau(i) {
  const sharp = (await import('sharp')).default;
  const [sang, toi] = BANG_MAU[i % BANG_MAU.length];
  let bokeh = '';
  for (let k = 0; k < 9; k++) {
    const x = (i * 137 + k * 211) % 1800, y = (i * 59 + k * 97) % 700, r = 40 + ((i + k) * 23) % 90;
    bokeh += `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" fill-opacity="${0.08 + (k % 3) * 0.05}"/>`;
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1200">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stop-color="${sang}"/><stop offset="1" stop-color="${toi}"/></linearGradient></defs>
    <rect width="1800" height="1200" fill="url(#g)"/>${bokeh}
    <ellipse cx="${700 + (i % 5) * 80}" cy="560" rx="150" ry="170" fill="#3b2f2a" fill-opacity="0.55"/>
    <rect x="${560 + (i % 5) * 80}" y="700" width="280" height="500" rx="120" fill="#3b2f2a" fill-opacity="0.55"/>
    <text x="60" y="90" font-family="Helvetica, Arial, sans-serif" font-size="34" fill="#fff" fill-opacity="0.85">Ảnh mẫu #${i} · dữ liệu demo T-Stamp Studio</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 86 }).toBuffer();
}
