// Nghiệp vụ dùng chung cho đơn hàng: đổi trạng thái có ghi lịch sử, tính tiền, gửi thông báo.
import { pool } from '../db.js';
import { HttpError } from '../utils.js';

export const TEN_TRANG_THAI = {
  ChoCoc: 'Chờ cọc', DaCoc: 'Đã cọc', DaXepLich: 'Đã xếp lịch', DaChup: 'Đã chụp',
  DangHauKy: 'Đang hậu kỳ', ChoDuyetLayout: 'Chờ duyệt layout', ChoTatToan: 'Chờ tất toán',
  DangIn: 'Đang in', HoanThanh: 'Hoàn thành', DaHuy: 'Đã hủy',
};

// Đổi trạng thái đơn (chỉ qua nghiệp vụ, không sửa tay) + ghi LichSuTrangThai + thông báo khách
export async function doiTrangThai(conn, idDonHang, moi, idNguoiThucHien = null, { tuTrangThai } = {}) {
  const [[dh]] = await conn.query(`SELECT IDDonHang, MaDonHang, IDKhachHang, TrangThai FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [idDonHang]);
  if (!dh) throw new HttpError(404, 'Không tìm thấy đơn hàng');
  if (tuTrangThai && !tuTrangThai.includes(dh.TrangThai)) {
    throw new HttpError(409, `Đơn ${dh.MaDonHang} đang ở trạng thái "${TEN_TRANG_THAI[dh.TrangThai]}", không thực hiện được thao tác này`);
  }
  if (dh.TrangThai === moi) return dh;
  await conn.query(`UPDATE DonHang SET TrangThai = ? WHERE IDDonHang = ?`, [moi, idDonHang]);
  await conn.query(
    `INSERT INTO LichSuTrangThai (IDDonHang, TrangThaiCu, TrangThaiMoi, IDNguoiThucHien) VALUES (?, ?, ?, ?)`,
    [idDonHang, dh.TrangThai, moi, idNguoiThucHien]
  );
  await guiThongBao(conn, {
    idKhachHang: dh.IDKhachHang, idDonHang, loai: 'DoiTrangThai', moc: `${idDonHang}:${moi}`,
    tieuDe: `Đơn ${dh.MaDonHang}: ${TEN_TRANG_THAI[moi]}`,
    noiDung: `Đơn hàng ${dh.MaDonHang} chuyển từ "${TEN_TRANG_THAI[dh.TrangThai]}" sang "${TEN_TRANG_THAI[moi]}".`,
  });
  return { ...dh, TrangThaiCu: dh.TrangThai, TrangThai: moi };
}

// Ghi thông báo trong ứng dụng. UNIQUE(LoaiThongBao, MocKichHoat, Kenh, MaNguoiNhan) => mỗi mốc chỉ gửi một lần.
export async function guiThongBao(conn, { idKhachHang = null, idNhanVien = null, idDonHang = null, loai, moc, tieuDe, noiDung, kenh = 'App' }) {
  await conn.query(
    `INSERT IGNORE INTO ThongBao (IDKhachHang, IDNhanVien, IDDonHang, LoaiThongBao, Kenh, MocKichHoat, TieuDe, NoiDung, TrangThai, ThoiGianGui)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'DaGui', NOW())`,
    [idKhachHang, idNhanVien, idDonHang, loai, kenh, String(moc).slice(0, 50), tieuDe, noiDung]
  );
}

// Tổng giá trị, đã thanh toán, còn lại (VIEW V_CongNoDonHang – mục 5.2 báo cáo)
export async function congNo(conn, idDonHang) {
  const [[r]] = await (conn || pool).query(`SELECT TongGiaTri, DaThanhToan, TienConLai FROM V_CongNoDonHang WHERE IDDonHang = ?`, [idDonHang]);
  return r ? { tongGiaTri: Number(r.TongGiaTri), daThanhToan: Number(r.DaThanhToan), conLai: Number(r.TienConLai) } : null;
}

// Tài khoản Quản lý đang hoạt động (người nhận thông báo công việc)
export async function dsQuanLy(conn) {
  const [ql] = await conn.query(`SELECT nv.IDNhanVien FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
                                  WHERE nd.VaiTro = 'QuanLy' AND nd.TrangThai = 'HoatDong'`);
  return ql.map((x) => x.IDNhanVien);
}

// Đơn "Chờ tất toán" đã thu đủ tiền => giao việc xuất file cho hậu kỳ (XL19) và báo Quản lý.
// Gọi ở cả hai chiều: khách trả đủ sau khi duyệt album, hoặc đã trả đủ từ trước rồi mới duyệt.
export async function baoXuatFile(conn, idDonHang) {
  const [[d]] = await conn.query(`SELECT MaDonHang, TrangThai, HinhThucNhan FROM DonHang WHERE IDDonHang = ?`, [idDonHang]);
  if (d.TrangThai !== 'ChoTatToan' || (await congNo(conn, idDonHang)).conLai > 0) return;
  const viec = d.HinhThucNhan === 'FileSo' ? 'xuất ảnh và album file số' : 'xuất file in';
  const [al] = await conn.query(
    `SELECT DISTINCT IDNhanVienHauKy FROM Album WHERE IDDonHang = ? AND TrangThai = 'DaDuyet' AND IDNhanVienHauKy IS NOT NULL`, [idDonHang]);
  for (const a of al) {
    await guiThongBao(conn, { idNhanVien: a.IDNhanVienHauKy, idDonHang, loai: 'GiaoViec', moc: `XF${idDonHang}:${a.IDNhanVienHauKy}`,
      tieuDe: `Đơn ${d.MaDonHang} đã tất toán – ${viec}`, noiDung: `Khách đã thanh toán đủ. Vui lòng ${viec} ở trang "Xuất file".` });
  }
  for (const id of await dsQuanLy(conn)) {
    await guiThongBao(conn, { idNhanVien: id, idDonHang, loai: 'GiaoViec', moc: `XFQL${idDonHang}`,
      tieuDe: `Đơn ${d.MaDonHang} đã tất toán`, noiDung: `Đang chờ hậu kỳ ${viec}. Mở đơn để nhắc hậu kỳ nếu cần.` });
  }
}

// Tiền cọc = Tổng giá trị × % cọc của gói, làm tròn đến nghìn đồng
export async function tienCoc(conn, idDonHang) {
  const [[r]] = await conn.query(
    `SELECT v.TongGiaTri, g.PhanTramCoc FROM V_CongNoDonHang v JOIN DonHang d ON d.IDDonHang = v.IDDonHang
       JOIN GoiDichVu g ON g.IDGoi = d.IDGoi WHERE v.IDDonHang = ?`, [idDonHang]
  );
  return Math.round((Number(r.TongGiaTri) * r.PhanTramCoc) / 100 / 1000) * 1000;
}

export async function taoMaDonHang(conn) {
  const nam = new Date().getFullYear();
  const [[r]] = await conn.query(`SELECT COUNT(*) AS n FROM DonHang WHERE MaDonHang LIKE ?`, [`TS-${nam}-%`]);
  return `TS-${nam}-${String(Number(r.n) + 1).padStart(5, '0')}`;
}

// Quyền xem đơn: nhân viên xem được mọi đơn (theo vai trò); khách chỉ xem đơn mình đứng tên hoặc là thành viên
export async function kiemTraQuyenXemDon(user, idDonHang) {
  const [[dh]] = await pool.query(`SELECT IDDonHang, IDKhachHang FROM DonHang WHERE IDDonHang = ?`, [idDonHang]);
  if (!dh) throw new HttpError(404, 'Không tìm thấy đơn hàng');
  if (user.vaiTro !== 'KhachHang') return dh;
  if (dh.IDKhachHang === user.idKhachHang) return dh;
  const [[tv]] = await pool.query(`SELECT 1 FROM ThanhVienDonHang WHERE IDDonHang = ? AND IDKhachHang = ?`, [idDonHang, user.idKhachHang]);
  if (!tv) throw new HttpError(403, 'Bạn không có quyền xem đơn hàng này');
  return dh;
}

// Chi tiết đầy đủ một đơn (dùng chung cho khách hàng và nhân viên)
export async function chiTietDon(idDonHang) {
  const [[dh]] = await pool.query(
    `SELECT d.*, g.TenGoi, g.LoaiGoi, g.SoBuoiChup, g.SoAnhChinhSua, g.SoTrangAlbum, g.SoLanSuaToiDa, g.PhanTramCoc, g.ThoiLuongPhut,
            kh.HoTen AS TenKhachHang, kh.SoDienThoai AS SdtKhachHang, kh.Email AS EmailKhachHang,
            nv.HoTen AS TenNhanVienTao
       FROM DonHang d JOIN GoiDichVu g ON g.IDGoi = d.IDGoi JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
       LEFT JOIN NhanVien nv ON nv.IDNhanVien = d.IDNhanVienTao
      WHERE d.IDDonHang = ?`, [idDonHang]
  );
  if (!dh) throw new HttpError(404, 'Không tìm thấy đơn hàng');
  const [phuTro] = await pool.query(
    `SELECT c.*, d.TenDichVu, d.LoaiPhuTro, d.DonViTinh FROM ChiTietPhuTro c JOIN DichVuPhuTro d ON d.IDDichVuPT = c.IDDichVuPT WHERE c.IDDonHang = ?`, [idDonHang]
  );
  const [buoiChup] = await pool.query(
    `SELECT b.*, p.TenPhong,
            (SELECT GROUP_CONCAT(CONCAT(n.HoTen, '|', pc.VaiTroTrongCa, '|', n.IDNhanVien) SEPARATOR ';')
               FROM PhanCongChup pc JOIN NhanVien n ON n.IDNhanVien = pc.IDNhanVien WHERE pc.IDBuoiChup = b.IDBuoiChup) AS PhanCong
       FROM BuoiChup b LEFT JOIN PhongChup p ON p.IDPhong = b.IDPhong WHERE b.IDDonHang = ? ORDER BY b.BatDau`, [idDonHang]
  );
  for (const b of buoiChup) {
    b.PhanCong = b.PhanCong ? b.PhanCong.split(';').map((s) => { const [hoTen, vaiTro, id] = s.split('|'); return { hoTen, vaiTro, idNhanVien: Number(id) }; }) : [];
  }
  const [thanhToan] = await pool.query(
    `SELECT t.*, n.HoTen AS TenNguoiGhiNhan FROM ThanhToan t LEFT JOIN NhanVien n ON n.IDNhanVien = t.IDNhanVienGhiNhan
      WHERE t.IDDonHang = ? ORDER BY t.ThoiGian`, [idDonHang]
  );
  const [phuPhi] = await pool.query(`SELECT * FROM PhuPhi WHERE IDDonHang = ? ORDER BY IDPhuPhi`, [idDonHang]);
  const [lichSu] = await pool.query(
    `SELECT l.*, COALESCE(nv.HoTen, kh.HoTen) AS NguoiThucHien FROM LichSuTrangThai l
       LEFT JOIN NhanVien nv ON nv.IDNguoiDung = l.IDNguoiThucHien LEFT JOIN KhachHang kh ON kh.IDNguoiDung = l.IDNguoiThucHien
      WHERE l.IDDonHang = ? ORDER BY l.ThoiGian, l.IDLichSu`, [idDonHang]
  );
  const [phienChonAnh] = await pool.query(
    `SELECT p.IDPhienChon, p.IDKhachHang, p.SoAnhDuocChon, p.TrangThai, p.ThoiGianChot, p.LyDoMoLai, kh.HoTen,
            (SELECT COUNT(*) FROM ChiTietChonAnh c WHERE c.IDPhienChon = p.IDPhienChon) AS SoDaChon
       FROM PhienChonAnh p JOIN KhachHang kh ON kh.IDKhachHang = p.IDKhachHang WHERE p.IDDonHang = ?`, [idDonHang]);
  const [[{ soAnh }]] = await pool.query(
    `SELECT COUNT(*) AS soAnh FROM Anh a JOIN BuoiChup b ON b.IDBuoiChup = a.IDBuoiChup WHERE b.IDDonHang = ? AND a.DaXoaFile = FALSE`, [idDonHang]);
  const [album] = await pool.query(
    `SELECT al.IDAlbum, al.TenAlbum, al.TrangThai, al.Deadline, al.SoTrangCamKet, al.SoLanSuaToiDa, al.SoLanSuaDaDung, al.ThoiGianXuatFile, n.HoTen AS TenHauKy
       FROM Album al LEFT JOIN NhanVien n ON n.IDNhanVien = al.IDNhanVienHauKy WHERE al.IDDonHang = ?`, [idDonHang]);
  const tien = await congNo(null, idDonHang);
  const coc = Math.round((tien.tongGiaTri * dh.PhanTramCoc) / 100 / 1000) * 1000;
  const [[danhGia]] = await pool.query(`SELECT SoSao, NoiDung, NgayTao FROM DanhGia WHERE IDDonHang = ?`, [idDonHang]);
  return { ...dh, phuTro, buoiChup, thanhToan, phuPhi, lichSu, phienChonAnh, soAnh: Number(soAnh), album, danhGia: danhGia || null, taiChinh: { ...tien, tienCoc: coc } };
}
