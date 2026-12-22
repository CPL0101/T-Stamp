// Album: XL12 bước 8 (phân công hậu kỳ) · XL17 (tải bản nháp, check-list ghim) · XL18 (ghim nhận xét, yêu cầu sửa, duyệt)
import crypto from 'node:crypto';
import express from 'express';
import sharp from 'sharp';
import { pool, withTransaction } from '../db.js';
import { config } from '../config.js';
import { authenticate, allow } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils.js';
import { baoXuatFile, congNo, doiTrangThai, guiThongBao, kiemTraQuyenXemDon } from '../services/donHang.js';
import { doc, ghi, tonTai, urlTaiLen, urlXem } from '../services/storage.js';
import { donTrangDoDang } from '../services/khoAnh.js';
import { banCoWatermark, keyThumb } from '../services/anh.js';

const router = express.Router();
router.use(authenticate);

export const TEN_TRANG_THAI_ALBUM = {
  ChoPhanCong: 'Chờ phân công', DangThietKe: 'Đang thiết kế', ChoDuyet: 'Chờ khách duyệt',
  YeuCauSua: 'Khách yêu cầu sửa', DaDuyet: 'Đã duyệt', DaXuatFile: 'Đã xuất file',
};
const keyXem = (key) => key.replace('/nhap/', '/nhap-xem/');
const tienToTrang = (a) => `don/${a.IDDonHang}/album/${a.IDAlbum}/nhap/`;

async function docAlbum(conn, id, khoa = false) {
  const [[a]] = await conn.query(
    `SELECT a.*, d.MaDonHang, d.TrangThai AS TrangThaiDon, d.IDKhachHang, kh.HoTen AS TenKhach, nv.HoTen AS TenHauKy
       FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
       LEFT JOIN NhanVien nv ON nv.IDNhanVien = a.IDNhanVienHauKy
      WHERE a.IDAlbum = ? ${khoa ? 'FOR UPDATE' : ''}`, [id]);
  if (!a) throw new HttpError(404, 'Không tìm thấy album');
  return a;
}
function laHauKyCuaAlbum(a, user) {
  if (a.TrangThai === 'ChoPhanCong' || !a.IDNhanVienHauKy) throw new HttpError(409, 'Album chưa được phân công hậu kỳ');
  if (a.IDNhanVienHauKy !== user.idNhanVien) throw new HttpError(403, 'Chỉ nhân viên hậu kỳ được giao album này mới thực hiện được');
}
async function quanLyDangLam(conn) {
  const [ql] = await conn.query(`SELECT nv.IDNhanVien FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
                                  WHERE nd.VaiTro = 'QuanLy' AND nd.TrangThai = 'HoatDong'`);
  return ql.map((x) => x.IDNhanVien);
}

// Trạng thái đơn theo các album (XL17 bước 4, XL18 bước 3 và 5)
async function capNhatDonTheoAlbum(conn, idDon, idNguoi) {
  const [ds] = await conn.query(`SELECT TrangThai FROM Album WHERE IDDonHang = ?`, [idDon]);
  const [[d]] = await conn.query(`SELECT TrangThai, MaDonHang, IDKhachHang FROM DonHang WHERE IDDonHang = ?`, [idDon]);
  if (!['DangHauKy', 'ChoDuyetLayout'].includes(d.TrangThai)) return d.TrangThai;
  if (ds.every((x) => ['DaDuyet', 'DaXuatFile'].includes(x.TrangThai))) {
    await doiTrangThai(conn, idDon, 'ChoTatToan', idNguoi);
    const cn = await congNo(conn, idDon);
    if (cn.conLai <= 0) { await baoXuatFile(conn, idDon); return 'ChoTatToan'; } // đã trả đủ từ trước
    await guiThongBao(conn, {
      idKhachHang: d.IDKhachHang, idDonHang: idDon, loai: 'NhacTatToan', moc: `${idDon}:tattoan`,
      tieuDe: `Đơn ${d.MaDonHang}: vui lòng tất toán`,
      noiDung: `Album đã được duyệt. Số tiền còn lại cần thanh toán: ${cn.conLai.toLocaleString('vi-VN')} đ. Ảnh thành phẩm và file in sẽ được xuất sau khi tất toán.`,
    });
    return 'ChoTatToan';
  }
  const moi = ds.some((x) => x.TrangThai === 'ChoDuyet') ? 'ChoDuyetLayout' : 'DangHauKy';
  await doiTrangThai(conn, idDon, moi, idNguoi);
  return moi;
}

// ---------------------------------------------------------------- Quản lý: phân công hậu kỳ (XL12 bước 8)
router.get('/phan-cong', allow('QuanLy'), asyncHandler(async (req, res) => {
  const [albums] = await pool.query(
    `SELECT a.IDAlbum, a.IDDonHang, a.TenAlbum, a.SoTrangCamKet, a.SoLanSuaToiDa, a.SoLanSuaDaDung, a.TrangThai, a.Deadline,
            a.IDNhanVienHauKy, nv.HoTen AS TenHauKy, d.MaDonHang, d.TrangThai AS TrangThaiDon, kh.HoTen AS TenKhach, g.TenGoi,
            (SELECT MAX(SoPhienBan) FROM PhienBanNhap p WHERE p.IDAlbum = a.IDAlbum) AS PhienBanMoiNhat,
            (SELECT COUNT(*) FROM ChiTietChonAnh c JOIN PhienChonAnh pc ON pc.IDPhienChon = c.IDPhienChon WHERE pc.IDDonHang = a.IDDonHang) AS SoAnhChon
       FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
       JOIN GoiDichVu g ON g.IDGoi = d.IDGoi LEFT JOIN NhanVien nv ON nv.IDNhanVien = a.IDNhanVienHauKy
      WHERE a.TrangThai <> 'DaXuatFile' AND d.TrangThai <> 'DaHuy'
      ORDER BY a.TrangThai = 'ChoPhanCong' DESC, a.Deadline IS NULL, a.Deadline`);
  const [hauKy] = await pool.query(
    `SELECT nv.IDNhanVien, nv.HoTen,
            (SELECT COUNT(*) FROM Album a WHERE a.IDNhanVienHauKy = nv.IDNhanVien AND a.TrangThai IN ('DangThietKe','ChoDuyet','YeuCauSua')) AS SoAlbumDangLam
       FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
      WHERE nv.BoPhan = 'HauKy' AND nv.TrangThai = 'DangLam' AND nd.TrangThai = 'HoatDong' ORDER BY nv.HoTen`);
  res.json({ albums, hauKy });
}));

router.put('/:id/phan-cong', allow('QuanLy'), asyncHandler(async (req, res) => {
  const idNV = Number(req.body.idNhanVien);
  const kq = await withTransaction(async (conn) => {
    const a = await docAlbum(conn, req.params.id, true);
    if (a.TrangThai === 'DaXuatFile') throw new HttpError(409, 'Album đã xuất file, không phân công lại được');
    if (a.TrangThaiDon === 'DaHuy') throw new HttpError(409, 'Đơn đã hủy');
    const [[nv]] = await conn.query(
      `SELECT nv.IDNhanVien, nv.HoTen FROM NhanVien nv JOIN NguoiDung nd ON nd.IDNguoiDung = nv.IDNguoiDung
        WHERE nv.IDNhanVien = ? AND nv.BoPhan = 'HauKy' AND nv.TrangThai = 'DangLam' AND nd.TrangThai = 'HoatDong'`, [idNV]);
    if (!nv) throw new HttpError(400, 'Nhân viên không thuộc bộ phận hậu kỳ hoặc đã nghỉ việc');
    if (a.IDNhanVienHauKy === idNV) throw new HttpError(400, `Album đã được giao cho ${nv.HoTen}`);
    await conn.query(
      `UPDATE Album SET IDNhanVienHauKy = ?, TrangThai = IF(TrangThai = 'ChoPhanCong', 'DangThietKe', TrangThai) WHERE IDAlbum = ?`,
      [idNV, a.IDAlbum]);
    const han = a.Deadline ? new Date(a.Deadline).toLocaleDateString('vi-VN') : 'chưa đặt';
    await guiThongBao(conn, {
      idNhanVien: idNV, idDonHang: a.IDDonHang, loai: 'GiaoViec', moc: `AL${a.IDAlbum}:${idNV}`,
      tieuDe: `Album mới được giao – đơn ${a.MaDonHang}`,
      noiDung: `${a.TenAlbum} (${a.SoTrangCamKet} trang). Hạn nộp bản nháp đầu: ${han}.`,
    });
    if (a.IDNhanVienHauKy) {
      await guiThongBao(conn, {
        idNhanVien: a.IDNhanVienHauKy, idDonHang: a.IDDonHang, loai: 'GiaoViec', moc: `AL${a.IDAlbum}:go:${idNV}`,
        tieuDe: `Album được giao lại – đơn ${a.MaDonHang}`,
        noiDung: `${a.TenAlbum} đã được Quản lý giao cho ${nv.HoTen}. Các phiên bản nháp đã có được giữ nguyên.`,
      });
    }
    return { message: a.IDNhanVienHauKy ? `Đã giao lại album cho ${nv.HoTen}. Deadline và các bản nháp được giữ nguyên.` : `Đã giao album cho ${nv.HoTen}.` };
  });
  res.json(kq);
}));

// ---------------------------------------------------------------- Hậu kỳ: album được giao
router.get('/cua-toi', allow('HauKy'), asyncHandler(async (req, res) => {
  const [albums] = await pool.query(
    `SELECT a.*, d.MaDonHang, d.TrangThai AS TrangThaiDon, kh.HoTen AS TenKhach, g.TenGoi,
            DATEDIFF(a.Deadline, CURDATE()) AS ConNgay,
            (SELECT MAX(SoPhienBan) FROM PhienBanNhap p WHERE p.IDAlbum = a.IDAlbum) AS PhienBanMoiNhat,
            (SELECT COUNT(*) FROM GhimNhanXet gh JOIN TrangAlbum t ON t.IDTrang = gh.IDTrang JOIN PhienBanNhap p ON p.IDPhienBan = t.IDPhienBan
              WHERE p.IDAlbum = a.IDAlbum AND p.TrangThai = 'YeuCauSua' AND gh.TrangThai = 'Mo') AS GhimMo
       FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
       JOIN GoiDichVu g ON g.IDGoi = d.IDGoi
      WHERE a.IDNhanVienHauKy = ? AND d.TrangThai <> 'DaHuy'
      ORDER BY FIELD(a.TrangThai, 'YeuCauSua', 'DangThietKe', 'ChoDuyet', 'DaDuyet', 'DaXuatFile'), a.Deadline`, [req.user.idNhanVien]);
  const canViec = albums.filter((a) => ['DangThietKe', 'YeuCauSua'].includes(a.TrangThai));
  res.json({
    albums,
    sapDenHan: canViec.filter((a) => !a.PhienBanMoiNhat && a.ConNgay !== null && a.ConNgay <= 2).length,
  });
}));

// ---------------------------------------------------------------- Chi tiết album (khách, hậu kỳ, Sale/Quản lý)
router.get('/:id', asyncHandler(async (req, res) => {
  const a = await docAlbum(pool, req.params.id);
  const laKhach = req.user.vaiTro === 'KhachHang';
  if (laKhach) await kiemTraQuyenXemDon(req.user, a.IDDonHang);
  else if (req.user.vaiTro === 'NhiepAnh') throw new HttpError(403, 'Bạn không có quyền xem album');

  const [dsPB] = await pool.query(
    `SELECT p.*, nv.HoTen AS NguoiUpload FROM PhienBanNhap p JOIN NhanVien nv ON nv.IDNhanVien = p.IDNguoiUpload
      WHERE p.IDAlbum = ? ORDER BY p.SoPhienBan DESC`, [a.IDAlbum]);
  const ids = dsPB.map((p) => p.IDPhienBan);
  const [trang] = ids.length ? await pool.query(`SELECT * FROM TrangAlbum WHERE IDPhienBan IN (?) ORDER BY SoTrang`, [ids]) : [[]];
  const [ghim] = ids.length ? await pool.query(
    `SELECT g.*, t.SoTrang, t.IDPhienBan, COALESCE(kh.HoTen, nvt.HoTen) AS NguoiTao, nv.HoTen AS NguoiXuLy
       FROM GhimNhanXet g JOIN TrangAlbum t ON t.IDTrang = g.IDTrang
       LEFT JOIN KhachHang kh ON kh.IDNguoiDung = g.IDNguoiTao LEFT JOIN NhanVien nvt ON nvt.IDNguoiDung = g.IDNguoiTao
       LEFT JOIN NhanVien nv ON nv.IDNhanVien = g.IDNguoiXuLy
      WHERE t.IDPhienBan IN (?) ORDER BY g.NgayTao, g.IDGhim`, [ids]) : [[]];

  const phienBan = dsPB.map((p) => ({
    IDPhienBan: p.IDPhienBan, SoPhienBan: p.SoPhienBan, TrangThai: p.TrangThai, NgayUpload: p.NgayUpload, NguoiUpload: p.NguoiUpload,
    trang: trang.filter((t) => t.IDPhienBan === p.IDPhienBan).map((t) => ({
      IDTrang: t.IDTrang, SoTrang: t.SoTrang, url: urlXem(keyXem(t.FileKey)),
      ghim: ghim.filter((g) => g.IDTrang === t.IDTrang).map((g) => ({
        IDGhim: g.IDGhim, x: Number(g.ToaDoX), y: Number(g.ToaDoY), NoiDung: g.NoiDung, TrangThai: g.TrangThai,
        LyDoKhongXuLy: g.LyDoKhongXuLy, NguoiTao: g.NguoiTao, NguoiXuLy: g.NguoiXuLy, NgayTao: g.NgayTao,
        cuaToi: g.IDNguoiTao === req.user.id,
      })),
    })),
  }));

  let anhDaChon = [];
  if (!laKhach) {
    const [ds] = await pool.query(
      `SELECT a.IDAnh, a.TenFile, a.FileGocKey, a.FilePreviewKey, c.GhiChu, kh.HoTen AS NguoiChon
         FROM ChiTietChonAnh c JOIN PhienChonAnh pc ON pc.IDPhienChon = c.IDPhienChon JOIN Anh a ON a.IDAnh = c.IDAnh
         JOIN KhachHang kh ON kh.IDKhachHang = pc.IDKhachHang
        WHERE pc.IDDonHang = ? AND a.DaXoaFile = FALSE ORDER BY a.TenFile`, [a.IDDonHang]);
    const choTaiGoc = req.user.vaiTro === 'HauKy' && a.IDNhanVienHauKy === req.user.idNhanVien;
    anhDaChon = ds.map((x) => ({
      IDAnh: x.IDAnh, TenFile: x.TenFile, GhiChu: x.GhiChu, NguoiChon: x.NguoiChon,
      thumb: urlXem(keyThumb(x.FilePreviewKey)),
      goc: choTaiGoc ? urlXem(x.FileGocKey, 60, x.TenFile) : null,
    }));
  }

  res.json({
    album: {
      IDAlbum: a.IDAlbum, IDDonHang: a.IDDonHang, TenAlbum: a.TenAlbum, MaDonHang: a.MaDonHang, TrangThaiDon: a.TrangThaiDon,
      TenKhach: a.TenKhach, TenHauKy: a.TenHauKy, IDNhanVienHauKy: a.IDNhanVienHauKy, TrangThai: a.TrangThai, Deadline: a.Deadline,
      SoTrangCamKet: a.SoTrangCamKet, SoLanSuaToiDa: a.SoLanSuaToiDa, SoLanSuaDaDung: a.SoLanSuaDaDung,
      conLuotSua: Math.max(0, a.SoLanSuaToiDa - a.SoLanSuaDaDung), NgayHoanThanh: a.NgayHoanThanh,
    },
    phienBan, anhDaChon,
    laHauKyPhuTrach: req.user.vaiTro === 'HauKy' && a.IDNhanVienHauKy === req.user.idNhanVien,
    demo: config.demoMode,
  });
}));

// ---------------------------------------------------------------- Hậu kỳ: xử lý ghim (check-list) – XL17 ngoại lệ
router.patch('/ghim/:id', allow('HauKy'), asyncHandler(async (req, res) => {
  const { trangThai } = req.body;
  const lyDo = req.body.lyDo?.trim() || null;
  if (!['DaXuLy', 'KhongTheXuLy', 'Mo'].includes(trangThai)) throw new HttpError(400, 'Trạng thái ghim không hợp lệ');
  if (trangThai === 'KhongTheXuLy' && !lyDo) throw new HttpError(400, 'Vui lòng nhập lý do không thể xử lý (khách sẽ thấy lý do này)');
  await withTransaction(async (conn) => {
    const [[g]] = await conn.query(
      `SELECT g.*, p.IDAlbum, p.TrangThai AS TrangThaiPB, p.SoPhienBan,
              (SELECT MAX(SoPhienBan) FROM PhienBanNhap x WHERE x.IDAlbum = p.IDAlbum) AS MoiNhat
         FROM GhimNhanXet g JOIN TrangAlbum t ON t.IDTrang = g.IDTrang JOIN PhienBanNhap p ON p.IDPhienBan = t.IDPhienBan
        WHERE g.IDGhim = ? FOR UPDATE`, [req.params.id]);
    if (!g) throw new HttpError(404, 'Không tìm thấy ghim');
    const a = await docAlbum(conn, g.IDAlbum);
    laHauKyCuaAlbum(a, req.user);
    if (g.SoPhienBan !== g.MoiNhat || g.TrangThaiPB !== 'YeuCauSua') throw new HttpError(409, 'Chỉ xử lý được ghim của phiên bản khách vừa yêu cầu sửa');
    await conn.query(
      `UPDATE GhimNhanXet SET TrangThai = ?, LyDoKhongXuLy = ?, IDNguoiXuLy = ?, ThoiGianXuLy = ? WHERE IDGhim = ?`,
      [trangThai, trangThai === 'KhongTheXuLy' ? lyDo.slice(0, 255) : null,
        trangThai === 'Mo' ? null : req.user.idNhanVien, trangThai === 'Mo' ? null : new Date(), g.IDGhim]);
  });
  res.json({ message: 'Đã cập nhật' });
}));

// ---------------------------------------------------------------- Hậu kỳ: tải trang bản nháp (đường dẫn ký, như ảnh gốc)
router.post('/:id/xin-url', allow('HauKy'), asyncHandler(async (req, res) => {
  const a = await docAlbum(pool, req.params.id);
  laHauKyCuaAlbum(a, req.user);
  const soTrang = Number(req.body.soTrang);
  if (!(Number.isInteger(soTrang) && soTrang > 0 && soTrang <= 200)) throw new HttpError(400, 'Số trang không hợp lệ');
  if (!['DangThietKe', 'YeuCauSua'].includes(a.TrangThai)) throw new HttpError(409, 'Album không ở bước tải bản nháp');
  // Bắt đầu lượt tải mới: xóa các trang của lượt trước bị lỗi giữa chừng để không chiếm chỗ
  await withTransaction(async (conn) => donTrangDoDang(conn, await docAlbum(conn, a.IDAlbum, true)));
  res.json({
    ds: Array.from({ length: soTrang }, () => {
      const key = `${tienToTrang(a)}${crypto.randomUUID()}.jpg`;
      return { key, url: urlTaiLen(key) };
    }),
  });
}));

// Chế độ demo: dàn trang mẫu tự động từ ảnh khách đã chọn (thay cho file layout thiết kế bằng phần mềm)
router.post('/:id/tao-trang-mau', allow('HauKy'), asyncHandler(async (req, res) => {
  if (!config.demoMode) throw new HttpError(404, 'Không có chức năng này');
  const a = await docAlbum(pool, req.params.id);
  laHauKyCuaAlbum(a, req.user);
  const [anh] = await pool.query(
    `SELECT a.FileGocKey, a.TenFile FROM ChiTietChonAnh c JOIN PhienChonAnh pc ON pc.IDPhienChon = c.IDPhienChon JOIN Anh a ON a.IDAnh = c.IDAnh
      WHERE pc.IDDonHang = ? AND a.DaXoaFile = FALSE ORDER BY a.TenFile`, [a.IDDonHang]);
  if (!anh.length) throw new HttpError(409, 'Đơn chưa có ảnh được chọn');
  const [[{ n }]] = await pool.query(`SELECT COUNT(*) AS n FROM PhienBanNhap WHERE IDAlbum = ?`, [a.IDAlbum]);
  const keys = [];
  for (let i = 1; i <= a.SoTrangCamKet; i++) {
    const key = `${tienToTrang(a)}${crypto.randomUUID()}.jpg`;
    await ghi(key, await dungTrangMau({ i, tong: a.SoTrangCamKet, tenAlbum: a.TenAlbum, phienBan: Number(n) + 1, anh }));
    keys.push(key);
  }
  res.json({ keys });
}));

export async function dungTrangMau({ i, tong, tenAlbum, phienBan, anh }) {
  const W = 1200, H = 1200;
  const nen = i === 1 ? '#2f2925' : i % 2 ? '#f6f1e8' : '#efe7da';
  const chu = i === 1 ? '#e8d3a8' : '#6e6257';
  const tieuDe = i === 1 ? `<text x="600" y="980" text-anchor="middle" font-family="Georgia, serif" font-size="64" fill="${chu}">${tenAlbum.replace(/[<&>]/g, '')}</text>` : '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="100%" height="100%" fill="${nen}"/>${tieuDe}
    <text x="${W - 60}" y="${H - 50}" text-anchor="end" font-family="Helvetica, Arial, sans-serif" font-size="26" fill="${chu}" fill-opacity="0.7">Trang ${i}/${tong} · bản nháp v${phienBan}</text></svg>`;
  const khung = i === 1 ? [[200, 160, 800, 700]] : i % 3 === 0 ? [[90, 90, 1020, 640], [90, 760, 495, 340], [615, 760, 495, 340]] : [[90, 140, 500, 880], [620, 140, 490, 880]];
  const lop = [];
  for (const [k, [x, y, w, h]] of khung.entries()) {
    const f = anh[(i * 3 + k) % anh.length];
    lop.push({ input: await sharp(await doc(f.FileGocKey)).resize(w, h, { fit: 'cover' }).toBuffer(), left: x, top: y });
  }
  return sharp(Buffer.from(svg)).composite(lop).jpeg({ quality: 85 }).toBuffer();
}

// XL17 – Tải lên bản nháp album
router.post('/:id/phien-ban', allow('HauKy'), asyncHandler(async (req, res) => {
  const keys = Array.isArray(req.body.keys) ? req.body.keys.map(String) : [];
  const kq = await withTransaction(async (conn) => {
    const a = await docAlbum(conn, req.params.id, true);
    laHauKyCuaAlbum(a, req.user);
    if (!['DangThietKe', 'YeuCauSua'].includes(a.TrangThai)) {
      throw new HttpError(409, a.TrangThai === 'ChoDuyet' ? 'Bản nháp hiện tại đang chờ khách duyệt' : 'Album đã được duyệt, không tải bản nháp mới');
    }
    if (!['DangHauKy', 'ChoDuyetLayout'].includes(a.TrangThaiDon)) throw new HttpError(409, 'Đơn không ở bước hậu kỳ (khách có thể đang chọn lại ảnh)');
    // Bước 1: bản sửa – mọi ghim của phiên bản trước phải được xử lý
    const [[truoc]] = await conn.query(`SELECT * FROM PhienBanNhap WHERE IDAlbum = ? ORDER BY SoPhienBan DESC LIMIT 1`, [a.IDAlbum]);
    if (truoc) {
      const [mo] = await conn.query(
        `SELECT g.IDGhim, t.SoTrang, g.NoiDung FROM GhimNhanXet g JOIN TrangAlbum t ON t.IDTrang = g.IDTrang
          WHERE t.IDPhienBan = ? AND g.TrangThai = 'Mo' ORDER BY t.SoTrang`, [truoc.IDPhienBan]);
      if (mo.length) {
        throw new HttpError(409, `Còn ${mo.length} ghim chưa xử lý: ${mo.slice(0, 5).map((g) => `trang ${g.SoTrang} – "${g.NoiDung.slice(0, 40)}"`).join('; ')}${mo.length > 5 ? '…' : ''}`, { ghimMo: mo });
      }
    }
    // Bước 2: số trang = số trang cam kết
    if (keys.length !== a.SoTrangCamKet) throw new HttpError(400, `Album cam kết ${a.SoTrangCamKet} trang, bạn đang tải ${keys.length} trang`);
    if (new Set(keys).size !== keys.length) throw new HttpError(400, 'Có trang bị trùng');
    for (const [i, key] of keys.entries()) {
      if (!key.startsWith(tienToTrang(a)) || key.includes('..')) throw new HttpError(400, `Trang ${i + 1}: file không thuộc album này`);
      if (!(await tonTai(key))) throw new HttpError(400, `Trang ${i + 1}: chưa tải file lên`);
      const buf = await doc(key);
      if (!(buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff)) throw new HttpError(400, `Trang ${i + 1}: chỉ nhận file JPEG`);
      await ghi(keyXem(key), await banCoWatermark(buf, 1600, false));
    }
    // Bước 3: tạo phiên bản + trang
    const so = (truoc?.SoPhienBan || 0) + 1;
    const [r] = await conn.query(`INSERT INTO PhienBanNhap (IDAlbum, SoPhienBan, IDNguoiUpload) VALUES (?, ?, ?)`, [a.IDAlbum, so, req.user.idNhanVien]);
    await conn.query(`INSERT INTO TrangAlbum (IDPhienBan, SoTrang, FileKey) VALUES ?`, [keys.map((k, i) => [r.insertId, i + 1, k])]);
    // Bước 4–5
    await conn.query(`UPDATE Album SET TrangThai = 'ChoDuyet' WHERE IDAlbum = ?`, [a.IDAlbum]);
    await capNhatDonTheoAlbum(conn, a.IDDonHang, req.user.id);
    await guiThongBao(conn, {
      idKhachHang: a.IDKhachHang, idDonHang: a.IDDonHang, loai: 'NhacDuyetLayout', moc: `PB${r.insertId}`,
      tieuDe: `Đơn ${a.MaDonHang}: bản nháp album v${so} đã sẵn sàng`,
      noiDung: `${a.TenAlbum} có bản nháp mới. Bạn có thể lật xem, ghim nhận xét lên từng trang, rồi gửi yêu cầu sửa hoặc duyệt album.`,
    });
    return { message: `Đã tải lên bản nháp v${so} (${keys.length} trang) và báo khách duyệt.`, soPhienBan: so };
  });
  res.json(kq);
}));

// ---------------------------------------------------------------- Khách hàng: ghim, yêu cầu sửa, duyệt (XL18)
async function phienBanChoKhach(conn, idPhienBan, user, khoaAlbum = false) {
  const [[p]] = await conn.query(`SELECT * FROM PhienBanNhap WHERE IDPhienBan = ?`, [idPhienBan]);
  if (!p) throw new HttpError(404, 'Không tìm thấy phiên bản');
  const a = await docAlbum(conn, p.IDAlbum, khoaAlbum);
  await kiemTraQuyenXemDon(user, a.IDDonHang);
  const [[{ moiNhat }]] = await conn.query(`SELECT MAX(SoPhienBan) AS moiNhat FROM PhienBanNhap WHERE IDAlbum = ?`, [a.IDAlbum]);
  if (p.SoPhienBan !== moiNhat) throw new HttpError(409, `Đây là phiên bản cũ (v${p.SoPhienBan}). Vui lòng xem phiên bản mới nhất v${moiNhat}.`);
  if (p.TrangThai !== 'ChoDuyet') throw new HttpError(409, p.TrangThai === 'DaDuyet' ? 'Album đã được duyệt' : 'Đã gửi yêu cầu sửa cho phiên bản này, vui lòng chờ bản nháp mới');
  return { p, a };
}

router.post('/trang/:idTrang/ghim', allow('KhachHang'), asyncHandler(async (req, res) => {
  const x = Number(req.body.x), y = Number(req.body.y);
  const noiDung = req.body.noiDung?.trim();
  if (!(x >= 0 && x <= 1 && y >= 0 && y <= 1)) throw new HttpError(400, 'Tọa độ ghim phải nằm trong trang (0–1)');
  if (!noiDung) throw new HttpError(400, 'Vui lòng nhập nội dung nhận xét');
  const [[t]] = await pool.query(`SELECT * FROM TrangAlbum WHERE IDTrang = ?`, [req.params.idTrang]);
  if (!t) throw new HttpError(404, 'Không tìm thấy trang');
  const id = await withTransaction(async (conn) => {
    await phienBanChoKhach(conn, t.IDPhienBan, req.user);
    const [r] = await conn.query(`INSERT INTO GhimNhanXet (IDTrang, IDNguoiTao, ToaDoX, ToaDoY, NoiDung) VALUES (?, ?, ?, ?, ?)`,
      [t.IDTrang, req.user.id, x.toFixed(4), y.toFixed(4), noiDung.slice(0, 2000)]);
    return r.insertId;
  });
  res.status(201).json({ message: 'Đã ghim nhận xét', idGhim: id });
}));

router.delete('/ghim/:id', allow('KhachHang'), asyncHandler(async (req, res) => {
  await withTransaction(async (conn) => {
    const [[g]] = await conn.query(`SELECT g.*, t.IDPhienBan FROM GhimNhanXet g JOIN TrangAlbum t ON t.IDTrang = g.IDTrang WHERE g.IDGhim = ?`, [req.params.id]);
    if (!g || g.IDNguoiTao !== req.user.id) throw new HttpError(404, 'Không tìm thấy ghim của bạn');
    await phienBanChoKhach(conn, g.IDPhienBan, req.user);
    await conn.query(`DELETE FROM GhimNhanXet WHERE IDGhim = ?`, [g.IDGhim]);
  });
  res.json({ message: 'Đã xóa ghim' });
}));

router.post('/phien-ban/:id/yeu-cau-sua', allow('KhachHang'), asyncHandler(async (req, res) => {
  const kq = await withTransaction(async (conn) => {
    const { p, a } = await phienBanChoKhach(conn, req.params.id, req.user, true); // khóa dòng Album: hai thành viên gửi cùng lúc chỉ tính lần đầu
    const [[{ n }]] = await conn.query(
      `SELECT COUNT(*) AS n FROM GhimNhanXet g JOIN TrangAlbum t ON t.IDTrang = g.IDTrang WHERE t.IDPhienBan = ?`, [p.IDPhienBan]);
    if (!Number(n)) throw new HttpError(400, 'Vui lòng ghim ít nhất một nhận xét lên trang cần sửa');
    if (a.SoLanSuaDaDung >= a.SoLanSuaToiDa) {
      throw new HttpError(409, `Bạn đã dùng hết ${a.SoLanSuaToiDa} lượt sửa của gói. Vui lòng liên hệ studio để mua thêm lượt sửa, hoặc duyệt album.`, { hetLuot: true });
    }
    await conn.query(`UPDATE PhienBanNhap SET TrangThai = 'YeuCauSua' WHERE IDPhienBan = ?`, [p.IDPhienBan]);
    await conn.query(`UPDATE Album SET TrangThai = 'YeuCauSua', SoLanSuaDaDung = SoLanSuaDaDung + 1 WHERE IDAlbum = ?`, [a.IDAlbum]);
    await guiThongBao(conn, {
      idNhanVien: a.IDNhanVienHauKy, idDonHang: a.IDDonHang, loai: 'GiaoViec', moc: `YCS${p.IDPhienBan}`,
      tieuDe: `Khách yêu cầu sửa – đơn ${a.MaDonHang}`,
      noiDung: `${a.TenAlbum} v${p.SoPhienBan}: ${n} nhận xét cần xử lý.`,
    });
    await capNhatDonTheoAlbum(conn, a.IDDonHang, req.user.id);
    const con = a.SoLanSuaToiDa - a.SoLanSuaDaDung - 1;
    return { message: `Đã gửi ${n} nhận xét cho hậu kỳ. Còn ${con} lượt sửa.`, conLuotSua: con };
  });
  res.json(kq);
}));

router.post('/phien-ban/:id/duyet', allow('KhachHang'), asyncHandler(async (req, res) => {
  const kq = await withTransaction(async (conn) => {
    const { p, a } = await phienBanChoKhach(conn, req.params.id, req.user, true);
    await conn.query(`UPDATE PhienBanNhap SET TrangThai = 'DaDuyet' WHERE IDPhienBan = ?`, [p.IDPhienBan]);
    await conn.query(`UPDATE Album SET TrangThai = 'DaDuyet', NgayHoanThanh = NOW() WHERE IDAlbum = ?`, [a.IDAlbum]);
    for (const id of [a.IDNhanVienHauKy, ...(await quanLyDangLam(conn))]) {
      await guiThongBao(conn, {
        idNhanVien: id, idDonHang: a.IDDonHang, loai: 'GiaoViec', moc: `DD${p.IDPhienBan}`,
        tieuDe: `Khách đã duyệt album – đơn ${a.MaDonHang}`, noiDung: `${a.TenAlbum} được duyệt ở bản nháp v${p.SoPhienBan}.`,
      });
    }
    const tt = await capNhatDonTheoAlbum(conn, a.IDDonHang, req.user.id);
    return {
      message: tt === 'ChoTatToan' && (await congNo(conn, a.IDDonHang)).conLai <= 0
        ? 'Cảm ơn bạn đã duyệt album! Đơn đã thanh toán đủ, studio đang xuất file cho bạn.'
        : tt === 'ChoTatToan'
        ? 'Cảm ơn bạn đã duyệt album! Đơn chuyển sang "Chờ tất toán": vui lòng thanh toán phần còn lại để studio xuất file in và bàn giao ảnh.'
        : 'Đã duyệt album này.',
      trangThaiDon: tt,
    };
  });
  res.json(kq);
}));

export default router;
