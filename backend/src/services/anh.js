// Phân hệ ảnh (XL15, XL14 bước 5, XL16 bước 5):
// - Tạo bản preview JPEG cạnh dài 1600 px + ảnh thu nhỏ 480 px, đóng watermark studio (tác vụ nền).
// - Kiểm tra điều kiện chuyển đơn sang "Đã chụp" và mở phiên chọn ảnh cho khách.
// - Khi mọi phiên chọn ảnh đã chốt: tạo album, đặt Deadline, chuyển đơn sang "Đang hậu kỳ".
import sharp from 'sharp';
import { pool, withTransaction } from '../db.js';
import { doc, ghi } from './storage.js';
import { doiTrangThai, guiThongBao } from './donHang.js';

export const keyThumb = (keyPreview) => keyPreview && keyPreview.replace('/preview/', '/thumb/');

function lopWatermark(w, h, nho = false) {
  const co = nho ? 18 : Math.max(26, Math.round(Math.min(w, h) / 22));
  const buoc = co * 17; // đủ rộng cho cả dòng chữ + khoảng cách
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
    <defs><pattern id="p" width="${buoc}" height="${co * 6}" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
      <text x="0" y="${co * 3}" font-family="Helvetica, Arial, sans-serif" font-size="${co}" font-weight="700" letter-spacing="${co / 5}"
            fill="#ffffff" fill-opacity="0.38" stroke="#000000" stroke-opacity="0.12" stroke-width="1">T-STAMP STUDIO</text>
    </pattern></defs>
    <rect width="100%" height="100%" fill="url(#p)"/>
    ${nho ? '' : `<rect x="0" y="${h - co * 1.9}" width="${w}" height="${co * 1.9}" fill="#000" fill-opacity="0.35"/>
    <text x="${w / 2}" y="${h - co * 0.65}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="${co * 0.7}" fill="#fff" fill-opacity="0.9">
      ẢNH XEM TRƯỚC – KHÔNG DÙNG ĐỂ IN ẤN · T-STAMP STUDIO</text>`}
  </svg>`;
  return Buffer.from(svg);
}

export async function banCoWatermark(buffer, canhDai, nho) {
  const { data, info } = await sharp(buffer).rotate()
    .resize(canhDai, canhDai, { fit: 'inside', withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  return sharp(data).composite([{ input: lopWatermark(info.width, info.height, nho) }])
    .jpeg({ quality: nho ? 72 : 80, mozjpeg: true }).toBuffer();
}

/** Tạo preview + thumbnail cho một ảnh; lỗi thì giữ FilePreviewKey = NULL để thử lại. */
export async function taoPreview(idAnh) {
  const [[a]] = await pool.query(
    `SELECT a.*, b.IDDonHang FROM Anh a JOIN BuoiChup b ON b.IDBuoiChup = a.IDBuoiChup WHERE a.IDAnh = ?`, [idAnh]);
  if (!a || a.FilePreviewKey || a.DaXoaFile) return;
  const goc = await doc(a.FileGocKey);
  const keyPreview = a.FileGocKey.replace('/goc/', '/preview/');
  await ghi(keyPreview, await banCoWatermark(goc, 1600, false));
  await ghi(keyThumb(keyPreview), await banCoWatermark(goc, 480, true));
  await pool.query(`UPDATE Anh SET FilePreviewKey = ? WHERE IDAnh = ?`, [keyPreview, idAnh]);
  await kiemTraDaChup(a.IDDonHang);
}

// Hàng đợi tác vụ nền đơn giản trong tiến trình (xử lý lần lượt từng ảnh)
const hangDoi = [];
let dangChay = false;
const thatBai = new Map();
export function xepHangPreview(...ids) {
  for (const id of ids) if (!hangDoi.includes(id)) hangDoi.push(id);
  if (!dangChay) chayHangDoi();
}
async function chayHangDoi() {
  dangChay = true;
  while (hangDoi.length) {
    const id = hangDoi.shift();
    try { await taoPreview(id); thatBai.delete(id); }
    catch (e) {
      thatBai.set(id, (thatBai.get(id) || 0) + 1);
      console.error(`[anh] Lỗi tạo preview ảnh ${id} (lần ${thatBai.get(id)}):`, e.message);
    }
  }
  dangChay = false;
}
/** Bộ hẹn giờ gọi định kỳ: thử lại các ảnh chưa có preview (tối đa 5 lần). */
export async function thuLaiPreview() {
  const [ds] = await pool.query(`SELECT IDAnh FROM Anh WHERE FilePreviewKey IS NULL AND DaXoaFile = FALSE`);
  xepHangPreview(...ds.map((r) => r.IDAnh).filter((id) => (thatBai.get(id) || 0) < 5));
}

/** Hạn mức ảnh của đơn = số ảnh của gói + số ảnh mua thêm (dịch vụ loại AnhThem). */
export async function hanMucAnh(conn, idDonHang) {
  const [[r]] = await conn.query(
    `SELECT g.SoAnhChinhSua + COALESCE((SELECT SUM(c.SoLuong) FROM ChiTietPhuTro c JOIN DichVuPhuTro d ON d.IDDichVuPT = c.IDDichVuPT
                                        WHERE c.IDDonHang = dh.IDDonHang AND d.LoaiPhuTro = 'AnhThem'), 0) AS HanMuc
       FROM DonHang dh JOIN GoiDichVu g ON g.IDGoi = dh.IDGoi WHERE dh.IDDonHang = ?`, [idDonHang]);
  return Number(r.HanMuc);
}

/**
 * XL14 bước 5 / XL15 bước 4–5: nếu mọi buổi chụp (không tính buổi hủy) đã Hoàn thành, mỗi buổi có ít nhất
 * một ảnh, mọi ảnh đã có preview và nhiếp ảnh viên đã bấm "Gửi ảnh cho khách" (NgayGuiAnh) thì đơn Đã xếp lịch → Đã chụp, tạo phiên chọn ảnh cho khách đứng tên
 * (và từng thành viên kỷ yếu tập thể), gửi thông báo mời chọn ảnh.
 */
export async function kiemTraDaChup(idDonHang, idNguoiThucHien = null) {
  return withTransaction(async (conn) => {
    const [[dh]] = await conn.query(`SELECT IDDonHang, MaDonHang, IDKhachHang, TrangThai FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [idDonHang]);
    if (!dh || dh.TrangThai !== 'DaXepLich') return false;
    const [buoi] = await conn.query(
      `SELECT b.IDBuoiChup, b.TrangThai, b.NgayGuiAnh,
              (SELECT COUNT(*) FROM Anh a WHERE a.IDBuoiChup = b.IDBuoiChup AND a.DaXoaFile = FALSE) AS SoAnh,
              (SELECT COUNT(*) FROM Anh a WHERE a.IDBuoiChup = b.IDBuoiChup AND a.DaXoaFile = FALSE AND a.FilePreviewKey IS NULL) AS ChuaPreview
         FROM BuoiChup b WHERE b.IDDonHang = ? AND b.TrangThai <> 'Huy'`, [idDonHang]);
    if (!buoi.length || !buoi.every((b) => b.TrangThai === 'HoanThanh' && b.NgayGuiAnh && b.SoAnh > 0 && Number(b.ChuaPreview) === 0)) return false;

    await doiTrangThai(conn, idDonHang, 'DaChup', idNguoiThucHien, { tuTrangThai: ['DaXepLich'] });
    const hanMuc = await hanMucAnh(conn, idDonHang);
    const [nguoi] = await conn.query(
      `SELECT ? AS IDKhachHang UNION SELECT IDKhachHang FROM ThanhVienDonHang WHERE IDDonHang = ?`, [dh.IDKhachHang, idDonHang]);
    for (const { IDKhachHang } of nguoi) {
      await conn.query(`INSERT IGNORE INTO PhienChonAnh (IDDonHang, IDKhachHang, SoAnhDuocChon) VALUES (?, ?, ?)`, [idDonHang, IDKhachHang, hanMuc]);
      await guiThongBao(conn, {
        idKhachHang: IDKhachHang, idDonHang, loai: 'NhacChonAnh', moc: `${idDonHang}:moi`,
        tieuDe: `Ảnh của đơn ${dh.MaDonHang} đã sẵn sàng`,
        noiDung: `Mời bạn vào chọn tối đa ${hanMuc} ảnh để studio chỉnh sửa và dàn trang album.`,
      });
    }
    return true;
  });
}

/**
 * XL16 bước 5: khi mọi phiên chọn ảnh của đơn đã chốt → tạo album (nếu chưa có), đặt Deadline
 * = ngày chốt + số ngày hậu kỳ của gói, chuyển đơn sang Đang hậu kỳ, báo Quản lý phân công.
 */
export async function sauKhiChot(conn, idDonHang, idNguoiThucHien) {
  const [[con]] = await conn.query(`SELECT COUNT(*) AS n FROM PhienChonAnh WHERE IDDonHang = ? AND TrangThai <> 'DaChot'`, [idDonHang]);
  if (con.n > 0) return false;
  const [[d]] = await conn.query(
    `SELECT dh.MaDonHang, g.TenGoi, g.SoTrangAlbum, g.SoLanSuaToiDa, g.SoNgayHauKy,
            COALESCE((SELECT SUM(c.SoLuong) FROM ChiTietPhuTro c JOIN DichVuPhuTro p ON p.IDDichVuPT = c.IDDichVuPT
                      WHERE c.IDDonHang = dh.IDDonHang AND p.LoaiPhuTro = 'TrangThem'), 0) AS TrangThem,
            COALESCE((SELECT SUM(c.SoLuong) FROM ChiTietPhuTro c JOIN DichVuPhuTro p ON p.IDDichVuPT = c.IDDichVuPT
                      WHERE c.IDDonHang = dh.IDDonHang AND p.LoaiPhuTro = 'LanSuaThem'), 0) AS LanSuaThem
       FROM DonHang dh JOIN GoiDichVu g ON g.IDGoi = dh.IDGoi WHERE dh.IDDonHang = ?`, [idDonHang]);
  const [[coAlbum]] = await conn.query(`SELECT COUNT(*) AS n FROM Album WHERE IDDonHang = ?`, [idDonHang]);
  if (!coAlbum.n) {
    await conn.query(
      `INSERT INTO Album (IDDonHang, TenAlbum, SoTrangCamKet, SoLanSuaToiDa) VALUES (?, ?, ?, ?)`,
      [idDonHang, `Album ${d.TenGoi}`, d.SoTrangAlbum + Number(d.TrangThem), d.SoLanSuaToiDa + Number(d.LanSuaThem)]);
  }
  await conn.query(`UPDATE Album SET Deadline = DATE_ADD(CURDATE(), INTERVAL ? DAY) WHERE IDDonHang = ? AND TrangThai <> 'DaXuatFile'`,
    [d.SoNgayHauKy, idDonHang]);
  await doiTrangThai(conn, idDonHang, 'DangHauKy', idNguoiThucHien, { tuTrangThai: ['DaChup'] });
  const [ql] = await conn.query(`SELECT nv.IDNhanVien FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
                                  WHERE nd.VaiTro = 'QuanLy' AND nd.TrangThai = 'HoatDong'`);
  for (const { IDNhanVien } of ql) {
    await guiThongBao(conn, {
      idNhanVien: IDNhanVien, idDonHang, loai: 'GiaoViec', moc: `${idDonHang}:chot:${Date.now() % 1e9}`,
      tieuDe: `Đơn ${d.MaDonHang} cần phân công hậu kỳ`,
      noiDung: `Khách đã chốt danh sách ảnh. Hạn bản nháp đầu tiên: ${d.SoNgayHauKy} ngày kể từ hôm nay.`,
    });
  }
  return true;
}
