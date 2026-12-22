// Kiểm thử đợt 4: phân công hậu kỳ (XL12 bước 8), tải bản nháp (XL17), ghim nhận xét / yêu cầu sửa / duyệt (XL18).
// Chạy trên CSDL vừa reset (album mẫu: 1 = đơn 00008 chờ phân công, 2 = đơn 00009 chờ duyệt, 3 = đơn 00010 yêu cầu sửa).
import mysql from 'mysql2/promise';
const B = process.env.API || 'http://localhost:4000/api';
let pass = 0, fail = 0;
const call = async (method, path, body, token) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch {}
  return { s: r.status, d };
};
const check = (name, cond, info) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, JSON.stringify(info)?.slice(0, 400)); } };
const login = async (email) => (await call('POST', '/auth/dang-nhap', { email, matKhau: 'Tstamp@2026' })).d.token;
const db = await mysql.createConnection({ host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME || 'tstamp', allowPublicKeyRetrieval: true });
// Bộ đợt 1 khóa hauky2 khi thử "sai mật khẩu 5 lần": mở khóa để dùng tài khoản này
await db.query(`UPDATE NguoiDung SET SoLanSaiMatKhau = 0, KhoaDen = NULL WHERE Email = 'hauky2@tstamp.test'`);
const q1 = async (sql, p) => (await db.query(sql, p))[0][0];

const [tQL, tSale, tHK, tHK2, tNA, tK1, tK2, tK3] = await Promise.all(['quanly', 'sale', 'hauky', 'hauky2', 'nhiepanh', 'khach', 'khach2', 'khach3'].map((u) => login(`${u}@tstamp.test`)));
const al = async (ma) => q1(`SELECT a.* FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang WHERE d.MaDonHang LIKE ?`, [`%-${ma}`]);
const ttDon = async (id) => (await q1(`SELECT TrangThai FROM DonHang WHERE IDDonHang = ?`, [id])).TrangThai;
const a1 = await al('00008'), a2 = await al('00009'), a3 = await al('00010');
const hk2 = await q1(`SELECT nv.IDNhanVien FROM NhanVien nv JOIN NguoiDung u ON u.IDNguoiDung = nv.IDNguoiDung WHERE u.Email = 'hauky2@tstamp.test'`);
const sale = await q1(`SELECT nv.IDNhanVien FROM NhanVien nv JOIN NguoiDung u ON u.IDNguoiDung = nv.IDNguoiDung WHERE u.Email = 'sale@tstamp.test'`);

// ---- Phân công hậu kỳ
let r = await call('GET', '/album/phan-cong', null, tSale); check('sale cannot open assignment page', r.s === 403, r);
r = await call('GET', '/album/phan-cong', null, tQL); check('manager sees albums + post-production staff', r.s === 200 && r.d.albums.some((a) => a.IDAlbum === a1.IDAlbum && a.TrangThai === 'ChoPhanCong') && r.d.hauKy.length >= 2, r.d);
r = await call('PUT', `/album/${a1.IDAlbum}/phan-cong`, { idNhanVien: sale.IDNhanVien }, tQL); check('cannot assign non post-production staff', r.s === 400, r);
r = await call('POST', `/album/${a1.IDAlbum}/tao-trang-mau`, null, tHK2); check('no draft upload before assignment', r.s === 409, r);
r = await call('PUT', `/album/${a1.IDAlbum}/phan-cong`, { idNhanVien: hk2.IDNhanVien }, tQL); check('assign album', r.s === 200, r);
check('album → DangThietKe', (await al('00008')).TrangThai === 'DangThietKe');
r = await call('GET', '/thong-bao', null, tHK2); check('editor notified', r.d.ds.some((t) => /Album mới được giao/.test(t.TieuDe)), r.d.ds.slice(0, 2));
r = await call('GET', '/album/cua-toi', null, tHK2); check('my albums list', r.s === 200 && r.d.albums.some((x) => x.IDAlbum === a1.IDAlbum && x.TrangThai === 'DangThietKe'), r.d);

// ---- XL17 tải bản nháp
r = await call('POST', `/album/${a1.IDAlbum}/tao-trang-mau`, null, tHK); check('other editor cannot upload', r.s === 403, r);
r = await call('POST', `/album/${a1.IDAlbum}/xin-url`, { soTrang: 1 }, tHK2);
const putUrl = r.d.ds[0];
await fetch('http://localhost:' + new URL(B).port + putUrl.url, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: Buffer.from('not a jpeg at all') });
r = await call('POST', `/album/${a1.IDAlbum}/tao-trang-mau`, null, tHK2); check('demo pages generated', r.s === 200 && r.d.keys.length === a1.SoTrangCamKet, r.d);
const keys = r.d.keys;
r = await call('POST', `/album/${a1.IDAlbum}/phien-ban`, { keys: keys.slice(1) }, tHK2); check('wrong page count rejected', r.s === 400 && /cam kết/.test(r.d.message), r);
r = await call('POST', `/album/${a1.IDAlbum}/phien-ban`, { keys: [...keys.slice(1), 'don/1/album/1/nhap/x.jpg'] }, tHK2); check('foreign key rejected', r.s === 400, r);
r = await call('POST', `/album/${a1.IDAlbum}/phien-ban`, { keys: [...keys.slice(1), putUrl.key] }, tHK2); check('non-JPEG page rejected', r.s === 400 && /JPEG/.test(r.d.message), r);
r = await call('POST', `/album/${a1.IDAlbum}/phien-ban`, { keys }, tHK2); check('draft v1 uploaded', r.s === 200 && r.d.soPhienBan === 1, r);
r = await call('POST', `/album/${a1.IDAlbum}/xin-url`, { soTrang: 1 }, tHK2); check('no upload links while awaiting review', r.s === 409, r);
check('album ChoDuyet, order → ChoDuyetLayout', (await al('00008')).TrangThai === 'ChoDuyet' && (await ttDon(a1.IDDonHang)) === 'ChoDuyetLayout');
r = await call('POST', `/album/${a1.IDAlbum}/phien-ban`, { keys }, tHK2); check('cannot upload while awaiting review', r.s === 409, r);
r = await call('GET', '/thong-bao', null, tK2); check('customer notified to review', r.d.ds.some((t) => /bản nháp album v1/.test(t.TieuDe)), r.d.ds.slice(0, 2));

// ---- XL18 khách xem, ghim, yêu cầu sửa
r = await call('GET', `/album/${a1.IDAlbum}`, null, tK1); check('other customer cannot view album', r.s === 403, r);
r = await call('GET', `/album/${a1.IDAlbum}`, null, tNA); check('photographer cannot view album', r.s === 403, r);
r = await call('GET', `/album/${a1.IDAlbum}`, null, tK2);
check('customer sees v1 pages (watermarked preview only, no originals)', r.s === 200 && r.d.phienBan[0].trang.length === a1.SoTrangCamKet && r.d.anhDaChon.length === 0 && r.d.phienBan[0].trang.every((t) => t.url.includes('nhap-xem')), r.d.phienBan?.[0]?.trang?.[0]);
const pb1 = r.d.phienBan[0], t1 = pb1.trang[0].IDTrang, t2 = pb1.trang[1].IDTrang;
r = await call('POST', `/album/trang/${t1}/ghim`, { x: 1.2, y: 0.5, noiDung: 'x' }, tK2); check('pin outside page rejected', r.s === 400, r);
r = await call('POST', `/album/trang/${t1}/ghim`, { x: 0.5, y: 0.5, noiDung: '  ' }, tK2); check('empty pin rejected', r.s === 400, r);
r = await call('POST', `/album/trang/${t1}/ghim`, { x: 0.5, y: 0.5, noiDung: 'x' }, tK1); check('other customer cannot pin', r.s === 403, r);
r = await call('POST', `/album/phien-ban/${pb1.IDPhienBan}/yeu-cau-sua`, null, tK2); check('revision needs at least one pin', r.s === 400, r);
r = await call('POST', `/album/trang/${t1}/ghim`, { x: 0.5, y: 0.8, noiDung: 'Đổi tên album' }, tK2); check('pin added', r.s === 201, r);
const ghimXoa = (await call('POST', `/album/trang/${t2}/ghim`, { x: 0.2, y: 0.2, noiDung: 'tạm' }, tK2)).d.idGhim;
r = await call('DELETE', `/album/ghim/${ghimXoa}`, null, tK2); check('customer deletes own pin', r.s === 200, r);
await call('POST', `/album/trang/${t2}/ghim`, { x: 0.3, y: 0.6, noiDung: 'Thay ảnh bên phải' }, tK2);
r = await call('POST', `/album/phien-ban/${pb1.IDPhienBan}/yeu-cau-sua`, null, tK2); check('revision request sent', r.s === 200 && r.d.conLuotSua === 1, r);
let x = await al('00008');
check('album YeuCauSua, revisions used 1, order back to DangHauKy', x.TrangThai === 'YeuCauSua' && x.SoLanSuaDaDung === 1 && (await ttDon(a1.IDDonHang)) === 'DangHauKy', x);
r = await call('POST', `/album/trang/${t1}/ghim`, { x: 0.1, y: 0.1, noiDung: 'muộn' }, tK2); check('no pins after revision sent', r.s === 409, r);
r = await call('GET', '/thong-bao', null, tHK2); check('editor notified of revision', r.d.ds.some((t) => /yêu cầu sửa/.test(t.TieuDe)), r.d.ds.slice(0, 2));

// ---- Check-list ghim, v2
r = await call('GET', `/album/${a1.IDAlbum}`, null, tHK2);
const ghim = r.d.phienBan[0].trang.flatMap((t) => t.ghim);
check('editor sees 2 open pins + chosen photos with original links', ghim.length === 2 && r.d.anhDaChon.length > 0 && r.d.anhDaChon.every((a) => a.goc), { n: ghim.length, anh: r.d.anhDaChon.length });
const keys2 = (await call('POST', `/album/${a1.IDAlbum}/tao-trang-mau`, null, tHK2)).d.keys;
r = await call('POST', `/album/${a1.IDAlbum}/phien-ban`, { keys: keys2 }, tHK2); check('v2 blocked while pins open (lists them)', r.s === 409 && r.d.ghimMo?.length === 2, r);
r = await call('PATCH', `/album/ghim/${ghim[0].IDGhim}`, { trangThai: 'DaXuLy' }, tHK); check('other editor cannot tick pin', r.s === 403, r);
r = await call('PATCH', `/album/ghim/${ghim[0].IDGhim}`, { trangThai: 'DaXuLy' }, tHK2); check('pin marked done', r.s === 200, r);
r = await call('PATCH', `/album/ghim/${ghim[1].IDGhim}`, { trangThai: 'KhongTheXuLy' }, tHK2); check('cannot-fix needs a reason', r.s === 400, r);
r = await call('PATCH', `/album/ghim/${ghim[1].IDGhim}`, { trangThai: 'KhongTheXuLy', lyDo: 'Không có ảnh thay thế cùng bối cảnh' }, tHK2); check('cannot-fix with reason', r.s === 200, r);
r = await call('POST', `/album/${a1.IDAlbum}/phien-ban`, { keys: keys2 }, tHK2); check('v2 uploaded', r.s === 200 && r.d.soPhienBan === 2, r);
r = await call('GET', `/album/${a1.IDAlbum}`, null, tK2);
check('customer sees v2 + reason on v1 pin', r.d.phienBan.length === 2 && r.d.phienBan[1].trang.flatMap((t) => t.ghim).some((g) => g.LyDoKhongXuLy === 'Không có ảnh thay thế cùng bối cảnh'), r.d.phienBan.map((p) => p.SoPhienBan));
r = await call('POST', `/album/phien-ban/${pb1.IDPhienBan}/duyet`, null, tK2); check('old version cannot be approved', r.s === 409 && /phiên bản cũ/.test(r.d.message), r);
const pb2 = (await call('GET', `/album/${a1.IDAlbum}`, null, tK2)).d.phienBan[0];

// ---- Hết lượt sửa
await db.query(`UPDATE Album SET SoLanSuaDaDung = SoLanSuaToiDa WHERE IDAlbum = ?`, [a1.IDAlbum]);
await call('POST', `/album/trang/${pb2.trang[0].IDTrang}/ghim`, { x: 0.4, y: 0.4, noiDung: 'sửa nữa' }, tK2);
r = await call('POST', `/album/phien-ban/${pb2.IDPhienBan}/yeu-cau-sua`, null, tK2); check('out of revisions → suggest buying more', r.s === 409 && r.d.hetLuot === true, r);

// ---- Duyệt → Chờ tất toán
r = await call('POST', `/album/phien-ban/${pb2.IDPhienBan}/duyet`, null, tK2); check('approve album', r.s === 200 && r.d.trangThaiDon === 'ChoTatToan', r);
x = await al('00008');
check('album DaDuyet with completion time, order ChoTatToan', x.TrangThai === 'DaDuyet' && x.NgayHoanThanh && (await ttDon(a1.IDDonHang)) === 'ChoTatToan', x);
r = await call('GET', '/thong-bao', null, tK2); check('customer asked to settle remaining amount', r.d.ds.some((t) => /tất toán/.test(t.TieuDe)), r.d.ds.slice(0, 3));
r = await call('PUT', `/album/${a1.IDAlbum}/phan-cong`, { idNhanVien: (await q1(`SELECT IDNhanVienHauKy AS i FROM Album WHERE IDAlbum = ?`, [a2.IDAlbum])).i }, tQL);
check('re-assign keeps drafts (allowed before export)', r.s === 200 && (await q1(`SELECT COUNT(*) AS n FROM PhienBanNhap WHERE IDAlbum = ?`, [a1.IDAlbum])).n === 2, r);

// ---- Album mẫu 3: check-list 3 ghim rồi tải v2
r = await call('GET', '/album/cua-toi', null, tHK); check('seeded revision album shows 3 open pins', r.d.albums.find((a) => a.IDAlbum === a3.IDAlbum)?.GhimMo === 3, r.d.albums);
const g3 = (await call('GET', `/album/${a3.IDAlbum}`, null, tHK)).d.phienBan[0].trang.flatMap((t) => t.ghim);
for (const g of g3) await call('PATCH', `/album/ghim/${g.IDGhim}`, { trangThai: 'DaXuLy' }, tHK);
const k3 = (await call('POST', `/album/${a3.IDAlbum}/tao-trang-mau`, null, tHK)).d.keys;
r = await call('POST', `/album/${a3.IDAlbum}/phien-ban`, { keys: k3 }, tHK); check('seeded album v2 uploaded, order → ChoDuyetLayout', r.s === 200 && (await ttDon(a3.IDDonHang)) === 'ChoDuyetLayout', r);

// ---- Mở lại phiên chọn ảnh bị chặn khi đã có bản nháp
const phien = await q1(`SELECT IDPhienChon FROM PhienChonAnh WHERE IDDonHang = ?`, [a3.IDDonHang]);
r = await call('POST', `/chon-anh/phien/${phien.IDPhienChon}/mo-lai`, { lyDo: 'Khách muốn đổi ảnh' }, tQL); check('reopen selection blocked once drafts exist', r.s === 409, r);

await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
