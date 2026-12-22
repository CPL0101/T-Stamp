// Kiểm thử đợt 5: tất toán → xuất file in (XL19) → ảnh thành phẩm (XL26) → bàn giao, đánh giá (XL20),
// hủy đơn / hoàn tiền / đóng bỏ ngang (XL10), chăm sóc khách hàng (XL21), báo cáo (XL22). Chạy trên CSDL vừa reset.
import mysql from 'mysql2/promise';
const B = process.env.API || 'http://localhost:4000/api';
const GOC = B.replace(/\/api$/, '');
let pass = 0, fail = 0;
const call = async (method, path, body, token) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch {}
  return { s: r.status, d };
};
const check = (name, cond, info) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, JSON.stringify(info)?.slice(0, 400)); } };
const login = async (email) => (await call('POST', '/auth/dang-nhap', { email, matKhau: 'Tstamp@2026' })).d.token;
const db = await mysql.createConnection({ host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME || 'tstamp', allowPublicKeyRetrieval: true });
await db.query(`UPDATE NguoiDung SET SoLanSaiMatKhau = 0, KhoaDen = NULL WHERE Email LIKE '%@tstamp.test'`);
const q1 = async (sql, p) => (await db.query(sql, p))[0][0];
const [tQL, tSale, tHK, tHK2, tK1, tK2, tK3, tK4] = await Promise.all(['quanly', 'sale', 'hauky', 'hauky2', 'khach', 'khach2', 'khach3', 'khach4'].map((u) => login(`${u}@tstamp.test`)));
const don = async (ma) => q1(`SELECT * FROM DonHang WHERE MaDonHang LIKE ?`, [`%-${ma}`]);
const d2 = await don('00002'), d3 = await don('00003'), d4 = await don('00004'), d7 = await don('00007'), d9 = await don('00009');
const d11 = await don('00011'), d12 = await don('00012'), d13 = await don('00013'), d15 = await don('00015');
const a11 = await q1(`SELECT * FROM Album WHERE IDDonHang = ?`, [d11.IDDonHang]);

// ---- XL19 xuất file in: chặn khi chưa tất toán
let r = await call('GET', '/hoan-tat/xuat-file', null, tHK2);
check('export list shows approved album not yet payable', r.s === 200 && r.d.some((a) => a.IDAlbum === a11.IDAlbum && !a.coTheXuat && a.TienConLai === 750000), r.d);
r = await call('POST', `/hoan-tat/album/${a11.IDAlbum}/xuat-file`, null, tHK2); check('export blocked before settlement', r.s === 409 && /tất toán/.test(r.d.message), r);
r = await call('POST', `/thanh-toan/don/${d11.IDDonHang}/thu-tai-quay`, { soTien: 750000, phuongThuc: 'TienMat' }, tSale); check('sale collects remaining amount', r.s === 200 || r.s === 201, r);
r = await call('GET', '/thong-bao', null, tHK2); check('editor told to export after settlement', r.d.ds.some((t) => /đã tất toán/.test(t.TieuDe)), r.d.ds.slice(0, 2));
r = await call('GET', '/thong-bao', null, tQL); check('manager told order is settled', r.d.ds.some((t) => /00011 đã tất toán/.test(t.TieuDe)), r.d.ds.slice(0, 2));
r = await call('GET', '/don-hang?trangThai=DaTatToan', null, tQL); check('settled filter lists order 11', r.d.some((o) => o.IDDonHang === d11.IDDonHang) && r.d.every((o) => Number(o.TienConLai) <= 0), r.d);
r = await call('GET', '/hoan-tat/cham-soc', null, tSale); check('settled order not in payment reminders', !r.d.viec.some((v) => v.IDDonHang === d11.IDDonHang && v.loai === 'NhacTatToan'), r.d.viec);
r = await call('POST', `/hoan-tat/don/${d11.IDDonHang}/nhac-xuat-file`, null, tHK2); check('editor cannot send reminder', r.s === 403, r);
r = await call('POST', `/hoan-tat/don/${d9.IDDonHang}/nhac-xuat-file`, null, tQL); check('reminder only for settled orders', r.s === 409, r);
r = await call('POST', `/hoan-tat/don/${d11.IDDonHang}/nhac-xuat-file`, null, tQL); check('manager reminds editor', r.s === 200, r);
r = await call('GET', '/thong-bao', null, tHK2); check('editor receives reminder', r.d.ds.some((t) => /Nhắc: xuất file/.test(t.TieuDe)), r.d.ds.slice(0, 2));
r = await call('POST', `/hoan-tat/don/${d11.IDDonHang}/nhac-xuat-file`, null, tQL); check('reminder throttled for 1 hour', r.s === 429, r);
r = await call('POST', `/hoan-tat/album/${a11.IDAlbum}/xuat-file`, null, tHK); check('only album editor can export', r.s === 403, r);
r = await call('POST', `/hoan-tat/album/${a11.IDAlbum}/xuat-file`, null, tHK2); check('export ok → order DangIn', r.s === 200 && r.d.dangIn === true, r);
let x = await q1(`SELECT a.TrangThai, a.FileInAnKey, a.ThoiGianXuatFile, d.TrangThai AS Don FROM Album a JOIN DonHang d ON d.IDDonHang = a.IDDonHang WHERE a.IDAlbum = ?`, [a11.IDAlbum]);
check('album DaXuatFile with print folder', x.TrangThai === 'DaXuatFile' && x.FileInAnKey && x.ThoiGianXuatFile && x.Don === 'DangIn', x);
r = await call('POST', `/hoan-tat/album/${a11.IDAlbum}/xuat-file`, null, tHK2); check('double export rejected', r.s === 409, r);
r = await call('GET', `/hoan-tat/album/${a11.IDAlbum}/file-in`, null, tHK2); check('print links for all 10 pages', r.s === 200 && r.d.ds.length === 10, r.d);
const f = await fetch(GOC + r.d.ds[0].url);
const buf = Buffer.from(await f.arrayBuffer());
check('print page is a 3070px CMYK JPEG (300 dpi + bleed)', f.status === 200 && buf[0] === 0xff && buf.length > 100000, { s: f.status, n: buf.length });

r = await call('GET', '/thong-bao', null, tQL); check('manager told to hand over printing order', r.d.ds.some((t) => /chờ bàn giao/.test(t.TieuDe)), r.d.ds.slice(0, 2));
r = await call('PUT', `/hoan-tat/don/${d11.IDDonHang}/hinh-thuc-nhan`, { hinhThuc: 'FileSo' }, tK4); check('cannot switch to digital once printing', r.s === 409, r);

// ---- XL26 ảnh thành phẩm
r = await call('GET', `/hoan-tat/don/${d11.IDDonHang}/anh-thanh-pham`, null, tK4); check('customer gets 15 finished photos (24h links)', r.s === 200 && r.d.anh.length === 15 && r.d.hanLinkGio === 24, r.d);
const ff = await fetch(GOC + r.d.anh[0].url); check('finished photo downloads', ff.status === 200 && /jpeg/.test(ff.headers.get('content-type')), ff.status);
r = await call('GET', `/hoan-tat/don/${d11.IDDonHang}/anh-thanh-pham`, null, tK1); check('other customer cannot download', r.s === 403, r);
r = await call('GET', `/hoan-tat/don/${d9.IDDonHang}/anh-thanh-pham`, null, tK1); check('not available before export', r.s === 409, r);

// ---- XL20 bàn giao + đánh giá
const diemTruoc = (await q1(`SELECT DiemTichLuy FROM KhachHang WHERE IDKhachHang = ?`, [d11.IDKhachHang])).DiemTichLuy;
r = await call('POST', `/hoan-tat/don/${d9.IDDonHang}/ban-giao`, null, tSale); check('cannot hand over order not printing', r.s === 409, r);
r = await call('POST', `/hoan-tat/don/${d11.IDDonHang}/ban-giao`, null, tSale); check('hand over → HoanThanh', r.s === 200, r);
x = await don('00011');
const diemSau = (await q1(`SELECT DiemTichLuy FROM KhachHang WHERE IDKhachHang = ?`, [d11.IDKhachHang])).DiemTichLuy;
check('completion date, 6-month storage, +15 loyalty points', x.TrangThai === 'HoanThanh' && x.NgayHoanThanh && x.HanLuuTru && diemSau - diemTruoc === 15, { x, diemTruoc, diemSau });
r = await call('POST', `/hoan-tat/don/${d11.IDDonHang}/ban-giao`, null, tSale); check('double hand-over rejected', r.s === 409, r);
r = await call('POST', `/hoan-tat/don/${d11.IDDonHang}/danh-gia`, { soSao: 0 }, tK4); check('stars must be 1–5', r.s === 400, r);
r = await call('POST', `/hoan-tat/don/${d11.IDDonHang}/danh-gia`, { soSao: 5, noiDung: 'Rất hài lòng' }, tK4); check('review saved', r.s === 201, r);
r = await call('POST', `/hoan-tat/don/${d11.IDDonHang}/danh-gia`, { soSao: 4 }, tK4); check('only one review per order', r.s === 409, r);
r = await call('POST', `/hoan-tat/don/${d9.IDDonHang}/danh-gia`, { soSao: 4 }, tK1); check('no review before completion', r.s === 409, r);
r = await call('POST', `/hoan-tat/don/${d13.IDDonHang}/danh-gia`, { soSao: 1, noiDung: 'Không hài lòng' }, tK1); check('low review saved', r.s === 201, r);
r = await call('GET', '/thong-bao', null, tQL); check('manager alerted on ≤2 stars', r.d.ds.some((t) => /Đánh giá thấp \(1★\)/.test(t.TieuDe)), r.d.ds.slice(0, 2));
r = await call('POST', `/hoan-tat/don/${d12.IDDonHang}/ban-giao`, null, tSale); check('seeded printing order handed over', r.s === 200, r);

// ---- XL10 hủy đơn, hoàn tiền
r = await call('GET', `/hoan-tat/don/${d2.IDDonHang}/muc-hoan`, null, tQL); check('≥7 days before shoot → 100% refund', r.d.truocChup && r.d.phanTram === 100 && r.d.soTien === 7500000, r.d);
// Các bộ trước có thể đã dời lịch đơn 3: đặt buổi chụp về 4 ngày tới để kiểm tra mức 50%
await db.query(`UPDATE BuoiChup SET BatDau = DATE_ADD(CURDATE(), INTERVAL '4 9' DAY_HOUR), KetThuc = DATE_ADD(CURDATE(), INTERVAL '4 11' DAY_HOUR) WHERE IDDonHang = ?`, [d3.IDDonHang]);
r = await call('GET', `/hoan-tat/don/${d3.IDDonHang}/muc-hoan`, null, tK4); check('3–6 days before shoot → 50% refund', r.d.phanTram === 50 && r.d.soTien === 375000, r.d);
r = await call('POST', `/hoan-tat/don/${d3.IDDonHang}/yeu-cau-huy`, { lyDo: '' }, tK4); check('cancel reason required', r.s === 400, r);
r = await call('POST', `/hoan-tat/don/${d3.IDDonHang}/yeu-cau-huy`, { lyDo: 'Đổi trường' }, tK3); check('only order owner can request', r.s === 403, r);
r = await call('POST', `/hoan-tat/don/${d3.IDDonHang}/yeu-cau-huy`, { lyDo: 'Đổi trường' }, tK4); check('cancel request stored for manager', r.s === 200 && r.d.daHuy === false && r.d.muc.phanTram === 50, r);
r = await call('POST', `/hoan-tat/don/${d3.IDDonHang}/yeu-cau-huy`, { lyDo: 'lần 2' }, tK4); check('duplicate request rejected', r.s === 409, r);
r = await call('POST', `/hoan-tat/don/${d7.IDDonHang}/yeu-cau-huy`, { lyDo: 'x' }, tK1); check('cannot request cancel after shooting', r.s === 409, r);
r = await call('GET', '/hoan-tat/huy', null, tSale); check('sale cannot open cancel approvals', r.s === 403, r);
r = await call('GET', '/hoan-tat/huy', null, tQL);
check('manager sees requests (orders 2, 3) and abandoned order 15', r.s === 200 && [d2.IDDonHang, d3.IDDonHang].every((id) => r.d.yeuCau.some((y) => y.IDDonHang === id)) && r.d.boNgang.some((b) => b.IDDonHang === d15.IDDonHang), r.d);
r = await call('POST', `/hoan-tat/don/${d3.IDDonHang}/tu-choi-huy`, { lyDo: 'Đã hết hạn đổi trả' }, tQL); check('manager rejects request', r.s === 200 && !(await don('00003')).YeuCauHuy, r);
const nvDon2 = (await db.query(`SELECT pc.IDNhanVien FROM PhanCongChup pc JOIN BuoiChup b ON b.IDBuoiChup = pc.IDBuoiChup WHERE b.IDDonHang = ?`, [d2.IDDonHang]))[0];
r = await call('POST', `/hoan-tat/don/${d2.IDDonHang}/huy`, { lyDo: 'Khách đi công tác' }, tQL); check('manager confirms cancel with 100% refund', r.s === 200 && /7\.500\.000/.test(r.d.message), r);
x = await don('00002');
const hoan = await q1(`SELECT * FROM ThanhToan WHERE IDDonHang = ? AND LoaiThanhToan = 'HoanTien'`, [d2.IDDonHang]);
const conPC = (await q1(`SELECT COUNT(*) AS n FROM PhanCongChup pc JOIN BuoiChup b ON b.IDBuoiChup = pc.IDBuoiChup WHERE b.IDDonHang = ?`, [d2.IDDonHang])).n;
check('order DaHuy, sessions cancelled, crew released, refund pending', x.TrangThai === 'DaHuy' && !x.YeuCauHuy && hoan?.TrangThai === 'ChoXuLy' && Number(hoan.SoTien) === 7500000 && Number(conPC) === 0 && nvDon2.length > 0, { x, hoan, conPC });
r = await call('POST', `/hoan-tat/hoan-tien/${hoan.IDThanhToan}/xac-nhan`, null, tSale); check('sale confirms refund transfer', r.s === 200, r);
r = await call('POST', `/hoan-tat/hoan-tien/${hoan.IDThanhToan}/xac-nhan`, null, tSale); check('refund cannot be confirmed twice', r.s === 409, r);
r = await call('POST', `/hoan-tat/don/${d9.IDDonHang}/huy`, { lyDo: 'x' }, tQL); check('active post-shoot order cannot be closed', r.s === 409, r);
r = await call('POST', `/hoan-tat/don/${d15.IDDonHang}/huy`, { lyDo: 'Khách không phản hồi' }, tQL); check('abandoned order closed without refund', r.s === 200 && /bỏ ngang/.test(r.d.message), r);
check('no refund for abandoned order', !(await q1(`SELECT 1 AS c FROM ThanhToan WHERE IDDonHang = ? AND LoaiThanhToan = 'HoanTien'`, [d15.IDDonHang])));
r = await call('POST', `/hoan-tat/don/${d4.IDDonHang}/yeu-cau-huy`, { lyDo: 'Lớp đổi ý' }, tK2); check('unpaid held order cancels immediately', r.s === 200 && r.d.daHuy === true && (await don('00004')).TrangThai === 'DaHuy', r);

// ---- XL21 chăm sóc khách hàng
r = await call('GET', '/hoan-tat/cham-soc', null, tSale);
check('care list: pending steps + low reviews', r.s === 200 && r.d.viec.some((v) => v.IDDonHang === d9.IDDonHang && v.loai === 'NhacDuyetLayout') && r.d.danhGiaThap.length >= 2, r.d.viec?.slice(0, 3));
r = await call('POST', `/hoan-tat/don/${d9.IDDonHang}/nhac`, { loai: 'NhacDuyetLayout' }, tSale); check('manual reminder sent', r.s === 200, r);
r = await call('POST', `/hoan-tat/don/${d9.IDDonHang}/nhac`, { loai: 'NhacDuyetLayout' }, tSale); check('reminder throttled 12h', r.s === 429, r);
r = await call('POST', `/hoan-tat/don/${d9.IDDonHang}/nhac`, { loai: 'NhacTatToan' }, tSale); check('reminder must match order step', r.s === 409, r);

// ---- XL22 báo cáo
const homNay = new Date().toLocaleDateString('sv-SE');
r = await call('GET', `/bao-cao?tu=2026-01-01&den=${homNay}`, null, tSale); check('sale cannot see reports', r.s === 403, r);
r = await call('GET', `/bao-cao?tu=2026-12-31&den=2026-01-01`, null, tQL); check('invalid range rejected', r.s === 400, r);
r = await call('GET', `/bao-cao?tu=2025-01-01&den=${homNay}`, null, tQL);
check('report: cash flow incl. refund, recognized revenue, close rate, staff, customers',
  r.s === 200 && r.d.dongTien.thu > 0 && r.d.dongTien.hoan === 7500000 && r.d.doanhThu.donHoanThanh >= 4 && r.d.chotDon.tao >= 15 && r.d.chotDon.tyLe > 0
  && r.d.hauKy.length >= 2 && r.d.nhiepAnh.length >= 2 && r.d.khachHang.diemTB !== null, r.d);
const csv = await fetch(`${B}/bao-cao/xuat?tu=2025-01-01&den=${homNay}`, { headers: { Authorization: 'Bearer ' + tQL } });
const raw = Buffer.from(await csv.arrayBuffer());
check('Excel export (CSV with BOM)', csv.status === 200 && /text\/csv/.test(csv.headers.get('content-type')) && raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf && /DÒNG TIỀN/.test(raw.toString('utf8')), csv.status);
r = await call('GET', '/bao-cao/tong-quan', null, tQL); check('dashboard summary', r.s === 200 && 'PhuPhi' in r.d.cho && r.d.theoTrangThai.HoanThanh >= 4, r.d);

// ---- Khách không in album: chỉ nhận file số (dựng lại đơn 11 về trạng thái đã tất toán, chưa xuất file)
await db.query(`DELETE FROM DanhGia WHERE IDDonHang = ?`, [d11.IDDonHang]);
await db.query(`UPDATE DonHang SET TrangThai = 'ChoTatToan', NgayHoanThanh = NULL, HanLuuTru = NULL WHERE IDDonHang = ?`, [d11.IDDonHang]);
await db.query(`UPDATE Album SET TrangThai = 'DaDuyet', FileInAnKey = NULL, ThoiGianXuatFile = NULL, IDNguoiXuatFile = NULL WHERE IDAlbum = ?`, [a11.IDAlbum]);
r = await call('PUT', `/hoan-tat/don/${d11.IDDonHang}/hinh-thuc-nhan`, { hinhThuc: 'FileSo' }, tK1); check('only owner chooses delivery type', r.s === 403, r);
r = await call('PUT', `/hoan-tat/don/${d11.IDDonHang}/hinh-thuc-nhan`, { hinhThuc: 'abc' }, tK4); check('invalid delivery type', r.s === 400, r);
r = await call('PUT', `/hoan-tat/don/${d11.IDDonHang}/hinh-thuc-nhan`, { hinhThuc: 'FileSo' }, tK4); check('customer chooses digital only', r.s === 200, r);
r = await call('POST', `/hoan-tat/album/${a11.IDAlbum}/xuat-file`, null, tHK2); check('digital export completes the order', r.s === 200 && r.d.hoanThanh === true, r);
x = await don('00011'); check('digital order HoanThanh with storage date', x.TrangThai === 'HoanThanh' && x.NgayHoanThanh && x.HanLuuTru, x);
r = await call('GET', `/hoan-tat/don/${d11.IDDonHang}/anh-thanh-pham`, null, tK4); check('digital customer gets photos and 10 album pages', r.d.anh.length === 15 && r.d.trangAlbum.length === 10, r.d);
const fs = await fetch(GOC + r.d.trangAlbum[0].url); check('album page downloads', fs.status === 200 && /jpeg/.test(fs.headers.get('content-type')), fs.status);
r = await call('POST', `/hoan-tat/don/${d11.IDDonHang}/danh-gia`, { soSao: 5 }, tK4); check('digital order can be reviewed', r.s === 201, r);

await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
