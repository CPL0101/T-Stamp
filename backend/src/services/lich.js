// Kiểm tra lịch: giờ hoạt động, công suất (thợ/phòng còn trống), trùng lịch nguồn lực.
// Công thức trùng (mục 5.2 báo cáo): A.BatDau < B.KetThuc + B.PhutDiChuyen  VÀ  B.BatDau < A.KetThuc + A.PhutDiChuyen
import { config } from '../config.js';
import { HttpError } from '../utils.js';

export const pad = (n) => String(n).padStart(2, '0');
// Định dạng DATETIME MySQL theo giờ địa phương
export const toSql = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
export const addMin = (d, m) => new Date(d.getTime() + m * 60000);

// Buổi chụp "đang chiếm lịch": chưa hủy, đơn chưa hủy; đơn Chờ cọc chỉ tính khi còn hạn giữ chỗ
const DANG_CHIEM = `b.TrangThai <> 'Huy' AND d.TrangThai <> 'DaHuy'
  AND (d.TrangThai <> 'ChoCoc' OR d.HanGiuCho > NOW())`;

// Giờ kết thúc muộn nhất: studio 21:00, ngoại cảnh 23:00 (concept buổi tối)
export const gioDong = (ngoaiCanh) => (ngoaiCanh ? config.gioDongCuaNgoaiCanh : config.gioDongCua);

// Quy định chọn lịch (Bảng 2.15 mục 4): bắt đầu sau hiện tại ≥ 24 giờ, nằm trong giờ hoạt động
export function kiemTraKhungGio(batDau, thoiLuongPhut, { boQua24h = false, ngoaiCanh = false } = {}) {
  if (Number.isNaN(batDau.getTime())) throw new HttpError(400, 'Thời gian không hợp lệ');
  const ketThuc = addMin(batDau, thoiLuongPhut);
  if (!boQua24h && batDau.getTime() < Date.now() + 24 * 3600000) {
    throw new HttpError(400, 'Buổi chụp phải bắt đầu sau thời điểm hiện tại ít nhất 24 giờ');
  }
  const moCua = new Date(batDau); moCua.setHours(config.gioMoCua, 0, 0, 0);
  const dongCua = new Date(batDau); dongCua.setHours(gioDong(ngoaiCanh), 0, 0, 0);
  if (batDau < moCua || ketThuc > dongCua) {
    throw new HttpError(400, ngoaiCanh
      ? `Buổi chụp ngoại cảnh phải nằm trong ${pad(config.gioMoCua)}:00–${config.gioDongCuaNgoaiCanh}:00`
      : `Buổi chụp trong studio phải nằm trong ${pad(config.gioMoCua)}:00–${config.gioDongCua}:00. Chụp buổi tối (đến ${config.gioDongCuaNgoaiCanh}:00) chỉ áp dụng cho ngoại cảnh`);
  }
  return ketThuc;
}

// Còn ít nhất một nhiếp ảnh viên trống, và phòng trống nếu chụp trong studio
export async function conCongSuat(conn, batDau, ketThuc, trongStudio, { boQuaBuoi = 0 } = {}) {
  const [[{ soTho }]] = await conn.query(
    `SELECT COUNT(*) AS soTho FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
      WHERE nv.BoPhan = 'NhiepAnh' AND nv.TrangThai = 'DangLam' AND nd.TrangThai = 'HoatDong'`
  );
  const [[{ soPhong }]] = await conn.query(`SELECT COUNT(*) AS soPhong FROM PhongChup WHERE TrangThai = 'HoatDong'`);
  const [[r]] = await conn.query(
    `SELECT COUNT(*) AS tong, SUM(b.DiaDiem IS NULL OR b.DiaDiem = '') AS trongStudio
       FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang
      WHERE ${DANG_CHIEM} AND b.IDBuoiChup <> ?
        AND b.BatDau < ? AND ? < DATE_ADD(b.KetThuc, INTERVAL b.PhutDiChuyen MINUTE)`,
    [boQuaBuoi, toSql(ketThuc), toSql(batDau)]
  );
  const thoBan = Number(r.tong || 0);
  const phongBan = Number(r.trongStudio || 0);
  return {
    conTho: soTho - thoBan,
    conPhong: soPhong - phongBan,
    ok: thoBan < soTho && (!trongStudio || phongBan < soPhong),
  };
}

// Danh sách buổi chụp trùng thời gian với một nhân viên / một phòng (dùng khi điều phối)
export async function timTrung(conn, { idBuoi, batDau, ketThuc, phutDiChuyen, idPhong, dsNhanVien }) {
  const params = [idBuoi, toSql(addMin(ketThuc, phutDiChuyen)), toSql(batDau)];
  const [rows] = await conn.query(
    `SELECT b.IDBuoiChup, b.BatDau, b.KetThuc, b.IDPhong, d.MaDonHang,
            (SELECT GROUP_CONCAT(pc.IDNhanVien) FROM PhanCongChup pc WHERE pc.IDBuoiChup = b.IDBuoiChup) AS NhanVien
       FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang
      WHERE ${DANG_CHIEM} AND b.IDBuoiChup <> ?
        AND b.BatDau < ? AND ? < DATE_ADD(b.KetThuc, INTERVAL b.PhutDiChuyen MINUTE)`,
    params
  );
  const trung = [];
  for (const b of rows) {
    const nv = (b.NhanVien || '').split(',').filter(Boolean).map(Number);
    if (idPhong && b.IDPhong === idPhong) trung.push({ loai: 'phong', maDon: b.MaDonHang, idBuoi: b.IDBuoiChup, batDau: b.BatDau });
    for (const id of dsNhanVien) if (nv.includes(id)) trung.push({ loai: 'nhanVien', idNhanVien: id, maDon: b.MaDonHang, idBuoi: b.IDBuoiChup, batDau: b.BatDau });
  }
  return trung;
}

// Khóa toàn cục ngắn cho các thao tác đặt/xếp lịch để hai khách không đặt trùng cùng lúc
export async function khoaLich(conn) {
  await conn.query(`SELECT IDPhong FROM PhongChup ORDER BY IDPhong FOR UPDATE`);
}
