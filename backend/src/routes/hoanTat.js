// Đợt 5 – hoàn tất đơn:
// XL19 Xuất file in (Hậu kỳ) · XL20 Bàn giao + đánh giá · XL26 Tải ảnh thành phẩm (Khách)
// XL10 Hủy đơn, đóng đơn bỏ ngang, hoàn tiền (Khách gửi yêu cầu, Quản lý xác nhận, Sale chuyển tiền)
// XL21 (phần thủ công) Chăm sóc khách hàng: Sale gửi nhắc
import express from 'express';
import sharp from 'sharp';
import { pool, withTransaction } from '../db.js';
import { authenticate, allow } from '../middleware/auth.js';
import { asyncHandler, HttpError } from '../utils.js';
import { congNo, doiTrangThai, dsQuanLy as quanLy, guiThongBao, kiemTraQuyenXemDon, TEN_TRANG_THAI } from '../services/donHang.js';
import { nhanBan, doc, ghi, tonTai, urlXem } from '../services/storage.js';
import { config } from '../config.js';

const router = express.Router();
router.use(authenticate);

const HAN_TAI_THANH_PHAM_PHUT = 24 * 60; // đường dẫn tải ảnh thành phẩm: 24 giờ
const fmtTien = (n) => `${Number(n).toLocaleString('vi-VN')} đ`;

// ================================================================ XL19 – Xuất file in (Hậu kỳ)
router.get('/xuat-file', allow('HauKy'), asyncHandler(async (req, res) => {
  const [ds] = await pool.query(
    `SELECT a.IDAlbum, a.IDDonHang, a.TenAlbum, a.SoTrangCamKet, a.TrangThai, a.NgayHoanThanh, a.ThoiGianXuatFile, a.FileInAnKey,
            d.MaDonHang, d.TrangThai AS TrangThaiDon, d.HinhThucNhan, kh.HoTen AS TenKhach, v.TienConLai,
            (SELECT MAX(SoPhienBan) FROM PhienBanNhap p WHERE p.IDAlbum = a.IDAlbum AND p.TrangThai = 'DaDuyet') AS BanDuyet
       FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
       JOIN V_CongNoDonHang v ON v.IDDonHang = d.IDDonHang
      WHERE a.IDNhanVienHauKy = ? AND a.TrangThai IN ('DaDuyet','DaXuatFile') AND d.TrangThai <> 'DaHuy'
      ORDER BY a.TrangThai = 'DaXuatFile', v.TienConLai > 0, a.NgayHoanThanh`, [req.user.idNhanVien]);
  res.json(ds.map((a) => ({ ...a, TienConLai: Number(a.TienConLai), coTheXuat: a.TrangThai === 'DaDuyet' && Number(a.TienConLai) <= 0 })));
}));

// Thông số xưởng in: 300 dpi, CMYK, lề xén 3 mm mỗi cạnh (mô phỏng bằng sharp)
const CHAT_LUONG = config.storage.canhNganToiDaPx ? 80 : 92; // kho nhỏ (bản cloud): nén mạnh hơn
export async function trangIn(buf) {
  const LE = 35; // 3 mm ở 300 dpi ≈ 35 px
  return sharp(buf).resize(3000, 3000, { fit: 'cover' })
    .extend({ top: LE, bottom: LE, left: LE, right: LE, extendWith: 'mirror' })
    .toColourspace('cmyk').withMetadata({ density: 300 }).jpeg({ quality: CHAT_LUONG }).toBuffer();
}

// Trang album dạng file số cho khách không in: RGB, giữ nguyên khổ, không lề xén
const trangSo = (buf) => sharp(buf).resize(3000, 3000, { fit: 'inside', withoutEnlargement: true }).toColourspace('srgb').jpeg({ quality: CHAT_LUONG }).toBuffer();

// Đóng đơn: ngày hoàn thành, hạn lưu trữ 6 tháng, điểm tích lũy, mời đánh giá (XL20 bước 1–2)
async function hoanThanhDon(conn, d, idNguoi, tuTrangThai) {
  await doiTrangThai(conn, d.IDDonHang, 'HoanThanh', idNguoi, { tuTrangThai });
  await conn.query(`UPDATE DonHang SET NgayHoanThanh = NOW(), HanLuuTru = DATE_ADD(CURDATE(), INTERVAL 6 MONTH) WHERE IDDonHang = ?`, [d.IDDonHang]);
  const diem = Math.floor((await congNo(conn, d.IDDonHang)).tongGiaTri / 100000);
  await conn.query(`UPDATE KhachHang SET DiemTichLuy = DiemTichLuy + ? WHERE IDKhachHang = ?`, [diem, d.IDKhachHang]);
  await guiThongBao(conn, {
    idKhachHang: d.IDKhachHang, idDonHang: d.IDDonHang, loai: 'NhacDanhGia', moc: `${d.IDDonHang}:danhgia`,
    tieuDe: `Đơn ${d.MaDonHang} đã hoàn thành – mời bạn đánh giá`,
    noiDung: `Cảm ơn bạn đã chọn T-Stamp Studio! Bạn được cộng ${diem} điểm tích lũy. Ảnh thành phẩm được lưu 6 tháng; hãy dành 1 phút đánh giá dịch vụ nhé.`,
  });
  return { diem };
}

// Khách (hoặc Sale ghi nhận thay khách) chọn in album hay chỉ nhận file; khóa khi đã có album xuất file
router.put('/don/:id/hinh-thuc-nhan', allow('KhachHang', 'Sale'), asyncHandler(async (req, res) => {
  const { hinhThuc } = req.body;
  if (!['InAlbum', 'FileSo'].includes(hinhThuc)) throw new HttpError(400, 'Hình thức nhận không hợp lệ');
  const dh = await kiemTraQuyenXemDon(req.user, req.params.id);
  if (req.user.vaiTro === 'KhachHang' && dh.IDKhachHang !== req.user.idKhachHang) throw new HttpError(403, 'Chỉ người đứng tên đơn được chọn hình thức nhận');
  await withTransaction(async (conn) => {
    const [[d]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [dh.IDDonHang]);
    if (['DangIn', 'HoanThanh', 'DaHuy'].includes(d.TrangThai)) throw new HttpError(409, `Đơn đang "${TEN_TRANG_THAI[d.TrangThai]}", không đổi được hình thức nhận`);
    const [[{ n }]] = await conn.query(`SELECT COUNT(*) AS n FROM Album WHERE IDDonHang = ? AND TrangThai = 'DaXuatFile'`, [d.IDDonHang]);
    if (Number(n)) throw new HttpError(409, 'Đã có album xuất file, không đổi được hình thức nhận');
    await conn.query(`UPDATE DonHang SET HinhThucNhan = ? WHERE IDDonHang = ?`, [hinhThuc, d.IDDonHang]);
  });
  res.json({ message: hinhThuc === 'FileSo' ? 'Đã ghi nhận: chỉ nhận file, không in album.' : 'Đã ghi nhận: in album.' });
}));

// Sale/Quản lý nhắc hậu kỳ xuất file cho đơn đã tất toán (mỗi giờ tối đa một lần)
router.post('/don/:id/nhac-xuat-file', allow('Sale'), asyncHandler(async (req, res) => {
  const kq = await withTransaction(async (conn) => {
    const [[d]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [req.params.id]);
    if (!d) throw new HttpError(404, 'Không tìm thấy đơn hàng');
    if (d.TrangThai !== 'ChoTatToan') throw new HttpError(409, 'Đơn không ở bước chờ xuất file');
    if ((await congNo(conn, d.IDDonHang)).conLai > 0) throw new HttpError(409, 'Khách chưa tất toán, chưa xuất file được');
    const [[{ gan }]] = await conn.query(
      `SELECT COUNT(*) AS gan FROM ThongBao WHERE IDDonHang = ? AND MocKichHoat LIKE 'XFN%' AND ThoiGianGui > DATE_SUB(NOW(), INTERVAL 1 HOUR)`, [d.IDDonHang]);
    if (Number(gan)) throw new HttpError(429, 'Vừa nhắc hậu kỳ trong 1 giờ qua');
    const [hk] = await conn.query(
      `SELECT DISTINCT nv.IDNhanVien, nv.HoTen FROM Album a JOIN NhanVien nv ON nv.IDNhanVien = a.IDNhanVienHauKy WHERE a.IDDonHang = ? AND a.TrangThai = 'DaDuyet'`, [d.IDDonHang]);
    for (const h of hk) {
      await guiThongBao(conn, { idNhanVien: h.IDNhanVien, idDonHang: d.IDDonHang, loai: 'GiaoViec', moc: `XFN${d.IDDonHang}:${Date.now()}`,
        tieuDe: `Nhắc: xuất file đơn ${d.MaDonHang}`, noiDung: 'Khách đã tất toán và đang chờ. Vui lòng xuất file ở trang "Xuất file".' });
    }
    return { message: `Đã nhắc hậu kỳ: ${hk.map((h) => h.HoTen).join(', ')}` };
  });
  res.json(kq);
}));

router.post('/album/:id/xuat-file', allow('HauKy'), asyncHandler(async (req, res) => {
  // Kiểm tra trước (ngoài transaction) để không giữ khóa trong lúc dựng file
  const [[a]] = await pool.query(`SELECT a.*, d.MaDonHang, d.IDKhachHang, d.HinhThucNhan FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang WHERE a.IDAlbum = ?`, [req.params.id]);
  if (!a) throw new HttpError(404, 'Không tìm thấy album');
  if (a.IDNhanVienHauKy !== req.user.idNhanVien) throw new HttpError(403, 'Chỉ hậu kỳ của album mới xuất file được');
  if (a.TrangThai !== 'DaDuyet') throw new HttpError(409, a.TrangThai === 'DaXuatFile' ? 'Album đã xuất file' : 'Album chưa được khách duyệt');
  if ((await congNo(null, a.IDDonHang)).conLai > 0) throw new HttpError(409, 'Khách chưa tất toán, chưa xuất file in được');

  const [[pb]] = await pool.query(`SELECT * FROM PhienBanNhap WHERE IDAlbum = ? AND TrangThai = 'DaDuyet' ORDER BY SoPhienBan DESC LIMIT 1`, [a.IDAlbum]);
  const [trang] = await pool.query(`SELECT * FROM TrangAlbum WHERE IDPhienBan = ? ORDER BY SoTrang`, [pb.IDPhienBan]);
  // Khách không in: xuất trang album dạng file số (RGB, không lề xén) thay cho file in
  const fileSo = a.HinhThucNhan === 'FileSo';
  const thuMucIn = `don/${a.IDDonHang}/album/${a.IDAlbum}/${fileSo ? 'so' : 'in'}/`;
  for (const t of trang) await ghi(`${thuMucIn}trang-${String(t.SoTrang).padStart(2, '0')}.jpg`, await (fileSo ? trangSo : trangIn)(await doc(t.FileKey)));
  // Ảnh thành phẩm: bản chỉnh sửa cuối của các ảnh khách đã chọn (bản demo dùng ảnh gốc, không watermark)
  const [anh] = await pool.query(
    `SELECT DISTINCT a.IDAnh, a.FileGocKey FROM ChiTietChonAnh c JOIN PhienChonAnh pc ON pc.IDPhienChon = c.IDPhienChon
       JOIN Anh a ON a.IDAnh = c.IDAnh WHERE pc.IDDonHang = ? AND a.FileThanhPhamKey IS NULL AND a.DaXoaFile = FALSE`, [a.IDDonHang]);
  for (const x of anh) {
    const key = x.FileGocKey.replace('/goc/', '/thanhpham/');
    if (!(await tonTai(key))) await nhanBan(x.FileGocKey, key);
    await pool.query(`UPDATE Anh SET FileThanhPhamKey = ? WHERE IDAnh = ?`, [key, x.IDAnh]);
  }

  const kq = await withTransaction(async (conn) => {
    const [[dh]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [a.IDDonHang]);
    if (dh.HinhThucNhan !== a.HinhThucNhan) throw new HttpError(409, 'Khách vừa đổi hình thức nhận, vui lòng tải lại trang và xuất lại');
    if ((await congNo(conn, a.IDDonHang)).conLai > 0) throw new HttpError(409, 'Khách chưa tất toán, chưa xuất file được');
    const [[cur]] = await conn.query(`SELECT TrangThai FROM Album WHERE IDAlbum = ? FOR UPDATE`, [a.IDAlbum]);
    if (cur.TrangThai !== 'DaDuyet') throw new HttpError(409, 'Album đã được xuất file');
    await conn.query(`UPDATE Album SET FileInAnKey = ?, IDNguoiXuatFile = ?, ThoiGianXuatFile = NOW(), TrangThai = 'DaXuatFile' WHERE IDAlbum = ?`,
      [thuMucIn, req.user.idNhanVien, a.IDAlbum]);
    const [[{ con }]] = await conn.query(`SELECT COUNT(*) AS con FROM Album WHERE IDDonHang = ? AND TrangThai <> 'DaXuatFile'`, [a.IDDonHang]);
    if (Number(con) === 0 && fileSo) {
      // Không có khâu in và giao album: file đã sẵn sàng để tải nên đơn hoàn thành luôn
      const { diem } = await hoanThanhDon(conn, dh, req.user.id, ['ChoTatToan']);
      return { message: `Đã xuất ${trang.length} trang album file số và ảnh thành phẩm. Khách không in nên đơn "Hoàn thành" luôn; khách được cộng ${diem} điểm.`, dangIn: false, hoanThanh: true };
    }
    if (Number(con) === 0) {
      await doiTrangThai(conn, a.IDDonHang, 'DangIn', req.user.id, { tuTrangThai: ['ChoTatToan'] });
      const nhan = new Set([...(await quanLy(conn)), ...(dh.IDNhanVienTao ? [dh.IDNhanVienTao] : [])]);
      for (const id of nhan) {
        await guiThongBao(conn, { idNhanVien: id, idDonHang: a.IDDonHang, loai: 'GiaoViec', moc: `BG${a.IDDonHang}`,
          tieuDe: `Đơn ${a.MaDonHang} đang in – chờ bàn giao`, noiDung: 'File in đã xuất. Khi khách nhận album, mở đơn và bấm "Xác nhận bàn giao" để hoàn thành đơn.' });
      }
      return { message: `Đã xuất ${trang.length} trang file in (300 dpi, CMYK, lề xén 3 mm). Đơn chuyển "Đang in"; khách đã có thể tải ảnh thành phẩm.`, dangIn: true };
    }
    return { message: `Đã xuất file in. Đơn còn ${con} album chưa xuất.`, dangIn: false };
  });
  res.json(kq);
}));

// Link tải file in cho xưởng in (có thời hạn)
router.get('/album/:id/file-in', allow('HauKy', 'Sale'), asyncHandler(async (req, res) => {
  const [[a]] = await pool.query(`SELECT a.*, d.MaDonHang FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang WHERE a.IDAlbum = ?`, [req.params.id]);
  if (!a?.FileInAnKey) throw new HttpError(404, 'Album chưa xuất file in');
  const [trang] = await pool.query(
    `SELECT t.SoTrang FROM TrangAlbum t JOIN PhienBanNhap p ON p.IDPhienBan = t.IDPhienBan WHERE p.IDAlbum = ? AND p.TrangThai = 'DaDuyet' ORDER BY t.SoTrang`, [a.IDAlbum]);
  res.json({
    hanPhut: HAN_TAI_THANH_PHAM_PHUT,
    ds: trang.map((t) => {
      const ten = `trang-${String(t.SoTrang).padStart(2, '0')}.jpg`;
      return { ten, url: urlXem(a.FileInAnKey + ten, HAN_TAI_THANH_PHAM_PHUT, `${a.MaDonHang}_${ten}`) };
    }),
  });
}));

// ================================================================ XL20 – Bàn giao (Sale) và đánh giá (Khách)
router.post('/don/:id/ban-giao', allow('Sale'), asyncHandler(async (req, res) => {
  const kq = await withTransaction(async (conn) => {
    const [[d]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [req.params.id]);
    if (!d) throw new HttpError(404, 'Không tìm thấy đơn hàng');
    if (d.TrangThai !== 'DangIn') throw new HttpError(409, `Chỉ bàn giao đơn đang in (đơn đang "${TEN_TRANG_THAI[d.TrangThai]}")`);
    const cn = await congNo(conn, d.IDDonHang);
    if (cn.conLai > 0) throw new HttpError(409, 'Đơn còn khoản chưa thanh toán');
    const { diem } = await hoanThanhDon(conn, d, req.user.id, ['DangIn']);
    return { message: `Đã bàn giao. Đơn hoàn thành, khách được cộng ${diem} điểm tích lũy; ảnh lưu đến ${new Date(Date.now() + 182 * 86400000).toLocaleDateString('vi-VN')}.` };
  });
  res.json(kq);
}));

router.post('/don/:id/danh-gia', allow('KhachHang'), asyncHandler(async (req, res) => {
  const soSao = Number(req.body.soSao);
  const noiDung = req.body.noiDung?.trim() || null;
  if (!(Number.isInteger(soSao) && soSao >= 1 && soSao <= 5)) throw new HttpError(400, 'Vui lòng chọn từ 1 đến 5 sao');
  const dh = await kiemTraQuyenXemDon(req.user, req.params.id);
  if (dh.IDKhachHang !== req.user.idKhachHang) throw new HttpError(403, 'Chỉ người đứng tên đơn được đánh giá');
  await withTransaction(async (conn) => {
    const [[d]] = await conn.query(`SELECT MaDonHang, TrangThai FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [dh.IDDonHang]);
    if (d.TrangThai !== 'HoanThanh') throw new HttpError(409, 'Chỉ đánh giá được sau khi đơn hoàn thành');
    const [[co]] = await conn.query(`SELECT 1 FROM DanhGia WHERE IDDonHang = ?`, [dh.IDDonHang]);
    if (co) throw new HttpError(409, 'Bạn đã đánh giá đơn này');
    await conn.query(`INSERT INTO DanhGia (IDDonHang, IDKhachHang, SoSao, NoiDung) VALUES (?, ?, ?, ?)`, [dh.IDDonHang, req.user.idKhachHang, soSao, noiDung]);
    if (soSao <= 2) {
      for (const id of await quanLy(conn)) {
        await guiThongBao(conn, {
          idNhanVien: id, idDonHang: dh.IDDonHang, loai: 'GiaoViec', moc: `DG${dh.IDDonHang}`,
          tieuDe: `Đánh giá thấp (${soSao}★) – đơn ${d.MaDonHang}`, noiDung: `Khách đánh giá ${soSao} sao${noiDung ? `: "${noiDung.slice(0, 120)}"` : ''}. Vui lòng liên hệ lại khách.`,
        });
      }
    }
  });
  res.status(201).json({ message: soSao <= 2 ? 'Cảm ơn bạn đã góp ý. Quản lý studio sẽ liên hệ lại với bạn.' : 'Cảm ơn bạn đã đánh giá!' });
}));

// ================================================================ XL26 – Tải ảnh thành phẩm (Khách)
router.get('/don/:id/anh-thanh-pham', allow('KhachHang'), asyncHandler(async (req, res) => {
  await kiemTraQuyenXemDon(req.user, req.params.id);
  const [[d]] = await pool.query(`SELECT IDDonHang, MaDonHang, TrangThai, HanLuuTru, HinhThucNhan FROM DonHang WHERE IDDonHang = ?`, [req.params.id]);
  if (!['DangIn', 'HoanThanh'].includes(d.TrangThai)) throw new HttpError(409, 'Ảnh thành phẩm chỉ mở sau khi studio xuất file');
  if ((await congNo(null, d.IDDonHang)).conLai > 0) throw new HttpError(409, 'Đơn chưa tất toán');
  const [anh] = await pool.query(
    `SELECT a.IDAnh, a.TenFile, a.FileThanhPhamKey, a.FilePreviewKey, a.DaXoaFile
       FROM ChiTietChonAnh c JOIN PhienChonAnh pc ON pc.IDPhienChon = c.IDPhienChon JOIN Anh a ON a.IDAnh = c.IDAnh
      WHERE pc.IDDonHang = ? AND pc.IDKhachHang = ? ORDER BY a.TenFile`, [d.IDDonHang, req.user.idKhachHang]);
  if (anh.length && anh.every((a) => a.DaXoaFile)) throw new HttpError(410, `Ảnh đã hết hạn lưu trữ (${new Date(d.HanLuuTru).toLocaleDateString('vi-VN')}) và đã được xóa`);
  // Khách không in: kèm các trang album file số
  const [trangAlbum] = d.HinhThucNhan === 'FileSo' ? await pool.query(
    `SELECT al.IDAlbum, al.TenAlbum, al.FileInAnKey, t.SoTrang FROM Album al JOIN PhienBanNhap p ON p.IDAlbum = al.IDAlbum AND p.TrangThai = 'DaDuyet'
       JOIN TrangAlbum t ON t.IDPhienBan = p.IDPhienBan WHERE al.IDDonHang = ? AND al.FileInAnKey IS NOT NULL ORDER BY al.IDAlbum, t.SoTrang`, [d.IDDonHang]) : [[]];
  res.json({
    trangAlbum: trangAlbum.map((t) => {
      const ten = `trang-${String(t.SoTrang).padStart(2, '0')}.jpg`;
      return { ten: `${t.TenAlbum} – trang ${t.SoTrang}`, tenFile: `album${t.IDAlbum}_${ten}`, url: urlXem(t.FileInAnKey + ten, HAN_TAI_THANH_PHAM_PHUT, `${d.MaDonHang}_album${t.IDAlbum}_${ten}`) };
    }),
    hanLuuTru: d.HanLuuTru, hanLinkGio: 24,
    anh: anh.filter((a) => a.FileThanhPhamKey && !a.DaXoaFile).map((a) => ({
      IDAnh: a.IDAnh, TenFile: a.TenFile,
      thumb: urlXem(a.FilePreviewKey.replace('/preview/', '/thumb/'), HAN_TAI_THANH_PHAM_PHUT),
      url: urlXem(a.FileThanhPhamKey, HAN_TAI_THANH_PHAM_PHUT, `${d.MaDonHang}_${a.TenFile}`),
    })),
  });
}));

// ================================================================ XL10 – Hủy đơn, đóng đơn bỏ ngang, hoàn tiền
const TRUOC_CHUP = ['ChoCoc', 'DaCoc', 'DaXepLich'];
const BO_NGANG = ['DaChup', 'DangHauKy', 'ChoDuyetLayout', 'ChoTatToan'];

// Mức hoàn theo chính sách: ≥ 7 ngày trước buổi chụp đầu: 100% tiền đã thu; 3–6 ngày: 50%; < 3 ngày: 0
export async function mucHoan(conn, idDon) {
  const [[d]] = await conn.query(
    `SELECT d.TrangThai, (SELECT MIN(BatDau) FROM BuoiChup WHERE IDDonHang = d.IDDonHang AND TrangThai <> 'Huy') AS NgayChup,
            (SELECT COUNT(*) FROM BuoiChup WHERE IDDonHang = d.IDDonHang AND TrangThai IN ('DangChup','HoanThanh')) AS DaChup
       FROM DonHang d WHERE d.IDDonHang = ?`, [idDon]);
  const daThu = (await congNo(conn, idDon)).daThanhToan;
  if (!TRUOC_CHUP.includes(d.TrangThai) || Number(d.DaChup) > 0 || (d.NgayChup && new Date(d.NgayChup) <= new Date())) {
    return { truocChup: false, phanTram: 0, soTien: 0, daThu, soNgay: null };
  }
  // Số ngày tính theo lịch: từ hôm nay đến ngày chụp đầu tiên
  const ngay = (t) => { const x = new Date(t); x.setHours(0, 0, 0, 0); return x.getTime(); };
  const soNgay = d.NgayChup ? Math.round((ngay(d.NgayChup) - ngay(Date.now())) / 86400000) : 99;
  const phanTram = soNgay >= 7 ? 100 : soNgay >= 3 ? 50 : 0;
  return { truocChup: true, phanTram, soTien: Math.round((daThu * phanTram) / 100 / 1000) * 1000, daThu, soNgay };
}

router.get('/don/:id/muc-hoan', asyncHandler(async (req, res) => {
  await kiemTraQuyenXemDon(req.user, req.params.id);
  res.json(await mucHoan(pool, req.params.id));
}));

async function thucHienHuy(conn, idDon, { lyDo, idNguoi, boNgang }) {
  const [[d]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [idDon]);
  const muc = boNgang ? { phanTram: 0, soTien: 0 } : await mucHoan(conn, idDon);
  await doiTrangThai(conn, idDon, 'DaHuy', idNguoi);
  await conn.query(`UPDATE DonHang SET LyDoHuy = ?, YeuCauHuy = NULL, NgayYeuCauHuy = NULL, HanGiuCho = NULL WHERE IDDonHang = ?`, [lyDo.slice(0, 255), idDon]);
  const [nv] = await conn.query(
    `SELECT DISTINCT pc.IDNhanVien FROM PhanCongChup pc JOIN BuoiChup b ON b.IDBuoiChup = pc.IDBuoiChup
      WHERE b.IDDonHang = ? AND b.TrangThai IN ('ChoXepLich','DaXepLich')`, [idDon]);
  await conn.query(`DELETE pc FROM PhanCongChup pc JOIN BuoiChup b ON b.IDBuoiChup = pc.IDBuoiChup WHERE b.IDDonHang = ? AND b.TrangThai IN ('ChoXepLich','DaXepLich')`, [idDon]);
  await conn.query(`UPDATE BuoiChup SET TrangThai = 'Huy' WHERE IDDonHang = ? AND TrangThai IN ('ChoXepLich','DaXepLich')`, [idDon]);
  if (muc.soTien > 0) {
    await conn.query(`INSERT INTO ThanhToan (IDDonHang, LoaiThanhToan, SoTien, PhuongThuc, TrangThai) VALUES (?, 'HoanTien', ?, 'ChuyenKhoan', 'ChoXuLy')`, [idDon, muc.soTien]);
  }
  await guiThongBao(conn, {
    idKhachHang: d.IDKhachHang, idDonHang: idDon, loai: 'DoiTrangThai', moc: `${idDon}:huy:hoan`,
    tieuDe: `Đơn ${d.MaDonHang} đã hủy`,
    noiDung: muc.soTien > 0 ? `Studio sẽ hoàn ${fmtTien(muc.soTien)} (${muc.phanTram}% số tiền đã thu) qua chuyển khoản.` : `Lý do: ${lyDo}. Đơn không phát sinh khoản hoàn tiền theo chính sách.`,
  });
  for (const { IDNhanVien } of nv) {
    await guiThongBao(conn, { idNhanVien: IDNhanVien, idDonHang: idDon, loai: 'GiaoViec', moc: `${idDon}:huy`, tieuDe: `Đơn ${d.MaDonHang} đã hủy`, noiDung: 'Lịch chụp của bạn trong đơn này đã được hủy.' });
  }
  return muc;
}

// Khách: hủy ngay đơn chưa cọc; đơn đã cọc thì gửi yêu cầu chờ Quản lý xác nhận
router.post('/don/:id/yeu-cau-huy', allow('KhachHang'), asyncHandler(async (req, res) => {
  const lyDo = req.body.lyDo?.trim();
  if (!lyDo) throw new HttpError(400, 'Vui lòng cho biết lý do hủy');
  const dh = await kiemTraQuyenXemDon(req.user, req.params.id);
  if (dh.IDKhachHang !== req.user.idKhachHang) throw new HttpError(403, 'Chỉ người đứng tên đơn được hủy đơn');
  const kq = await withTransaction(async (conn) => {
    const [[d]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [dh.IDDonHang]);
    const muc = await mucHoan(conn, d.IDDonHang);
    if (!muc.truocChup) throw new HttpError(409, 'Chỉ hủy được trước ngày chụp đầu tiên. Vui lòng liên hệ studio.');
    if (d.YeuCauHuy) throw new HttpError(409, 'Bạn đã gửi yêu cầu hủy, vui lòng chờ studio xác nhận');
    if (d.TrangThai === 'ChoCoc' && muc.daThu === 0) {
      await thucHienHuy(conn, d.IDDonHang, { lyDo: `Khách hủy: ${lyDo}`, idNguoi: req.user.id });
      return { message: 'Đã hủy đơn. Khung giờ giữ chỗ đã được giải phóng.', daHuy: true };
    }
    await conn.query(`UPDATE DonHang SET YeuCauHuy = ?, NgayYeuCauHuy = NOW() WHERE IDDonHang = ?`, [lyDo.slice(0, 255), d.IDDonHang]);
    for (const id of await quanLy(conn)) {
      await guiThongBao(conn, {
        idNhanVien: id, idDonHang: d.IDDonHang, loai: 'GiaoViec', moc: `YCH${d.IDDonHang}:${Date.now() % 1e9}`,
        tieuDe: `Yêu cầu hủy đơn ${d.MaDonHang}`, noiDung: `Lý do: ${lyDo}. Mức hoàn đề xuất ${muc.phanTram}% = ${fmtTien(muc.soTien)}.`,
      });
    }
    return { message: `Đã gửi yêu cầu hủy. Mức hoàn dự kiến ${muc.phanTram}% (${fmtTien(muc.soTien)}), chờ Quản lý studio xác nhận.`, daHuy: false, muc };
  });
  res.json(kq);
}));

// Quản lý: danh sách yêu cầu hủy + đơn có thể đóng bỏ ngang (khách không phản hồi > 30 ngày sau lần nhắc cuối)
router.get('/huy', allow('QuanLy'), asyncHandler(async (req, res) => {
  const [yeuCau] = await pool.query(
    `SELECT d.IDDonHang, d.MaDonHang, d.TrangThai, d.YeuCauHuy, d.NgayYeuCauHuy, kh.HoTen AS TenKhach
       FROM DonHang d JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang WHERE d.YeuCauHuy IS NOT NULL ORDER BY d.NgayYeuCauHuy`);
  for (const y of yeuCau) y.muc = await mucHoan(pool, y.IDDonHang);
  const [boNgang] = await pool.query(
    `SELECT d.IDDonHang, d.MaDonHang, d.TrangThai, kh.HoTen AS TenKhach,
            (SELECT MAX(ThoiGianGui) FROM ThongBao t WHERE t.IDDonHang = d.IDDonHang AND t.IDKhachHang = d.IDKhachHang) AS NhacCuoi
       FROM DonHang d JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
      WHERE d.TrangThai IN (?) AND NOT (d.TrangThai = 'ChoTatToan' AND (SELECT v.TienConLai FROM V_CongNoDonHang v WHERE v.IDDonHang = d.IDDonHang) <= 0)
     HAVING NhacCuoi IS NOT NULL AND NhacCuoi < DATE_SUB(NOW(), INTERVAL 30 DAY) ORDER BY NhacCuoi`, [BO_NGANG]);
  const [hoanTien] = await pool.query(
    `SELECT t.IDThanhToan, t.SoTien, t.TrangThai, t.ThoiGian, d.IDDonHang, d.MaDonHang, kh.HoTen AS TenKhach, kh.SoDienThoai
       FROM ThanhToan t JOIN DonHang d ON d.IDDonHang = t.IDDonHang JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
      WHERE t.LoaiThanhToan = 'HoanTien' ORDER BY t.TrangThai = 'ChoXuLy' DESC, t.ThoiGian DESC LIMIT 50`);
  res.json({ yeuCau, boNgang, hoanTien });
}));

router.post('/don/:id/huy', allow('QuanLy'), asyncHandler(async (req, res) => {
  const lyDo = req.body.lyDo?.trim();
  if (!lyDo) throw new HttpError(400, 'Vui lòng nhập lý do hủy');
  const kq = await withTransaction(async (conn) => {
    const [[d]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [req.params.id]);
    if (!d) throw new HttpError(404, 'Không tìm thấy đơn hàng');
    if (['DangIn', 'HoanThanh', 'DaHuy'].includes(d.TrangThai)) throw new HttpError(409, 'Không hủy được đơn đang in, đã hoàn thành hoặc đã hủy');
    const muc = await mucHoan(conn, d.IDDonHang);
    let boNgang = false;
    if (!muc.truocChup) {
      // Đóng đơn bỏ ngang: chỉ khi khách không phản hồi quá 30 ngày sau lần nhắc cuối; không hoàn tiền
      const [[{ nhacCuoi }]] = await conn.query(`SELECT MAX(ThoiGianGui) AS nhacCuoi FROM ThongBao WHERE IDDonHang = ? AND IDKhachHang = ?`, [d.IDDonHang, d.IDKhachHang]);
      if (d.TrangThai === 'ChoTatToan' && (await congNo(conn, d.IDDonHang)).conLai <= 0) {
        throw new HttpError(409, 'Khách đã thanh toán đủ: không đóng bỏ ngang được, hãy nhắc hậu kỳ xuất file');
      }
      if (!BO_NGANG.includes(d.TrangThai) || !nhacCuoi || new Date(nhacCuoi) > new Date(Date.now() - 30 * 86400000)) {
        throw new HttpError(409, 'Đơn đã qua ngày chụp: chỉ đóng bỏ ngang được khi khách không phản hồi quá 30 ngày sau lần nhắc cuối');
      }
      boNgang = true;
    }
    const m = await thucHienHuy(conn, d.IDDonHang, { lyDo: boNgang ? `Đóng đơn bỏ ngang: ${lyDo}` : lyDo, idNguoi: req.user.id, boNgang });
    return { message: m.soTien > 0 ? `Đã hủy đơn. Tạo lệnh hoàn ${fmtTien(m.soTien)} (${m.phanTram}%) chờ Sale chuyển tiền.` : boNgang ? 'Đã đóng đơn bỏ ngang, không hoàn tiền.' : 'Đã hủy đơn, không phát sinh hoàn tiền.' };
  });
  res.json(kq);
}));

router.post('/don/:id/tu-choi-huy', allow('QuanLy'), asyncHandler(async (req, res) => {
  const lyDo = req.body.lyDo?.trim();
  if (!lyDo) throw new HttpError(400, 'Vui lòng nhập lý do từ chối');
  await withTransaction(async (conn) => {
    const [[d]] = await conn.query(`SELECT * FROM DonHang WHERE IDDonHang = ? FOR UPDATE`, [req.params.id]);
    if (!d?.YeuCauHuy) throw new HttpError(404, 'Đơn không có yêu cầu hủy');
    await conn.query(`UPDATE DonHang SET YeuCauHuy = NULL, NgayYeuCauHuy = NULL WHERE IDDonHang = ?`, [d.IDDonHang]);
    await guiThongBao(conn, { idKhachHang: d.IDKhachHang, idDonHang: d.IDDonHang, loai: 'DoiTrangThai', moc: `TCH${d.IDDonHang}:${Date.now() % 1e9}`,
      tieuDe: `Yêu cầu hủy đơn ${d.MaDonHang} chưa được chấp nhận`, noiDung: `Studio phản hồi: ${lyDo}` });
  });
  res.json({ message: 'Đã từ chối yêu cầu hủy và báo khách' });
}));

// Sale: lệnh hoàn tiền chờ chuyển
router.get('/hoan-tien', allow('Sale'), asyncHandler(async (req, res) => {
  const [ds] = await pool.query(
    `SELECT t.IDThanhToan, t.SoTien, t.TrangThai, t.ThoiGian, d.IDDonHang, d.MaDonHang, d.LyDoHuy, kh.HoTen AS TenKhach, kh.SoDienThoai
       FROM ThanhToan t JOIN DonHang d ON d.IDDonHang = t.IDDonHang JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang
      WHERE t.LoaiThanhToan = 'HoanTien' ORDER BY t.TrangThai = 'ChoXuLy' DESC, t.ThoiGian DESC LIMIT 50`);
  res.json(ds);
}));

// Sale: xác nhận đã chuyển khoản hoàn tiền
router.post('/hoan-tien/:id/xac-nhan', allow('Sale'), asyncHandler(async (req, res) => {
  await withTransaction(async (conn) => {
    const [[t]] = await conn.query(`SELECT t.*, d.IDKhachHang, d.MaDonHang FROM ThanhToan t JOIN DonHang d ON d.IDDonHang = t.IDDonHang WHERE t.IDThanhToan = ? FOR UPDATE`, [req.params.id]);
    if (!t || t.LoaiThanhToan !== 'HoanTien') throw new HttpError(404, 'Không tìm thấy lệnh hoàn tiền');
    if (t.TrangThai !== 'ChoXuLy') throw new HttpError(409, 'Lệnh hoàn tiền đã được xử lý');
    await conn.query(`UPDATE ThanhToan SET TrangThai = 'ThanhCong', IDNhanVienGhiNhan = ?, ThoiGian = NOW() WHERE IDThanhToan = ?`, [req.user.idNhanVien, t.IDThanhToan]);
    await guiThongBao(conn, { idKhachHang: t.IDKhachHang, idDonHang: t.IDDonHang, loai: 'XacNhanThanhToan', moc: `TT${t.IDThanhToan}`,
      tieuDe: `Đã hoàn tiền đơn ${t.MaDonHang}`, noiDung: `Studio đã chuyển hoàn ${fmtTien(t.SoTien)} vào tài khoản của bạn.` });
  });
  res.json({ message: 'Đã xác nhận hoàn tiền' });
}));

// ================================================================ XL21 – Chăm sóc khách hàng (Sale): việc cần nhắc + gửi nhắc thủ công
const VIEC_NHAC = [
  { loai: 'NhacChonAnh', ten: 'Chưa chốt danh sách ảnh', sql: `d.TrangThai = 'DaChup'` },
  { loai: 'NhacDuyetLayout', ten: 'Chưa duyệt bản nháp album', sql: `d.TrangThai = 'ChoDuyetLayout'` },
  { loai: 'NhacTatToan', ten: 'Chưa tất toán', sql: `d.TrangThai = 'ChoTatToan' AND (SELECT v.TienConLai FROM V_CongNoDonHang v WHERE v.IDDonHang = d.IDDonHang) > 0` },
  { loai: 'NhacDanhGia', ten: 'Chưa đánh giá dịch vụ', sql: `d.TrangThai = 'HoanThanh' AND NOT EXISTS (SELECT 1 FROM DanhGia g WHERE g.IDDonHang = d.IDDonHang)` },
];
router.get('/cham-soc', allow('Sale'), asyncHandler(async (req, res) => {
  const ds = [];
  for (const v of VIEC_NHAC) {
    const [rows] = await pool.query(
      `SELECT d.IDDonHang, d.MaDonHang, d.TrangThai, kh.HoTen, kh.SoDienThoai,
              (SELECT MAX(l.ThoiGian) FROM LichSuTrangThai l WHERE l.IDDonHang = d.IDDonHang) AS TuLuc
         FROM DonHang d JOIN KhachHang kh ON kh.IDKhachHang = d.IDKhachHang WHERE ${v.sql}`);
    for (const r of rows) {
      const [[n]] = await pool.query(`SELECT MAX(ThoiGianGui) AS lanCuoi, COUNT(*) AS soLan FROM ThongBao WHERE IDDonHang = ? AND LoaiThongBao = ?`, [r.IDDonHang, v.loai]);
      ds.push({ ...r, loai: v.loai, viec: v.ten, lanNhacCuoi: n.lanCuoi, soLanNhac: Number(n.soLan) });
    }
  }
  const [danhGiaThap] = await pool.query(
    `SELECT g.*, d.MaDonHang, kh.HoTen, kh.SoDienThoai FROM DanhGia g JOIN DonHang d ON d.IDDonHang = g.IDDonHang
       JOIN KhachHang kh ON kh.IDKhachHang = g.IDKhachHang WHERE g.SoSao <= 2 ORDER BY g.NgayTao DESC`);
  res.json({ viec: ds.sort((a, b) => new Date(a.TuLuc) - new Date(b.TuLuc)), danhGiaThap });
}));

router.post('/don/:id/nhac', allow('Sale'), asyncHandler(async (req, res) => {
  const v = VIEC_NHAC.find((x) => x.loai === req.body.loai);
  if (!v) throw new HttpError(400, 'Loại nhắc không hợp lệ');
  const [[d]] = await pool.query(`SELECT d.* FROM DonHang d WHERE d.IDDonHang = ? AND ${v.sql}`, [req.params.id]);
  if (!d) throw new HttpError(409, 'Đơn không còn ở bước cần nhắc này');
  const [[n]] = await pool.query(`SELECT MAX(ThoiGianGui) AS lanCuoi FROM ThongBao WHERE IDDonHang = ? AND LoaiThongBao = ?`, [d.IDDonHang, v.loai]);
  if (n.lanCuoi && Date.now() - new Date(n.lanCuoi) < 12 * 3600000) throw new HttpError(429, 'Đơn này vừa được nhắc trong 12 giờ qua');
  const cn = await congNo(null, d.IDDonHang);
  const noiDung = {
    NhacChonAnh: 'Ảnh của bạn đã sẵn sàng. Vui lòng chọn và chốt danh sách ảnh để studio bắt đầu hậu kỳ.',
    NhacDuyetLayout: 'Bản nháp album đang chờ bạn duyệt hoặc góp ý.',
    NhacTatToan: `Album đã duyệt. Vui lòng thanh toán phần còn lại ${fmtTien(cn.conLai)} để studio xuất file in và bàn giao.`,
    NhacDanhGia: 'Bạn hài lòng với dịch vụ chứ? Hãy dành 1 phút đánh giá để studio phục vụ tốt hơn.',
  }[v.loai];
  await guiThongBao(pool, { idKhachHang: d.IDKhachHang, idDonHang: d.IDDonHang, loai: v.loai, moc: `${d.IDDonHang}:tay:${Date.now()}`, tieuDe: `Đơn ${d.MaDonHang}: ${v.ten.toLowerCase()}`, noiDung });
  await guiThongBao(pool, { idKhachHang: d.IDKhachHang, idDonHang: d.IDDonHang, loai: v.loai, kenh: 'Zalo', moc: `${d.IDDonHang}:tay:${Date.now()}`, tieuDe: `Đơn ${d.MaDonHang}`, noiDung });
  res.json({ message: 'Đã gửi nhắc qua ứng dụng và Zalo (giả lập)' });
}));

export default router;
