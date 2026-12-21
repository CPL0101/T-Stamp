// Kiểm thử XL13 – Đổi lịch buổi chụp. Chạy trên CSDL vừa reset (dùng đơn mẫu TS-…-00001, 00002, 00003, 00007).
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
const pad = (n) => String(n).padStart(2, '0');
const ngay = (soNgay) => { const d = new Date(Date.now() + soNgay * 86400000); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };

const tSale = await login('sale@tstamp.test'), tQL = await login('quanly@tstamp.test');
const tKH = await login('khach@tstamp.test'), tNA = await login('nhiepanh@tstamp.test');
const db = await mysql.createConnection({ host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME || 'tstamp', allowPublicKeyRetrieval: true });
const buoiCua = async (ma) => (await db.query(`SELECT b.*, d.IDDonHang FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang WHERE d.MaDonHang LIKE ? ORDER BY b.BatDau LIMIT 1`, [`%-${ma}`]))[0][0];
const b1 = await buoiCua('00001'), b3 = await buoiCua('00003');

let r = await call('POST', `/doi-lich/buoi/${b1.IDBuoiChup}`, { batDau: `${ngay(6)}T10:00`, lyDo: 'x' }, tKH); check('customer cannot reschedule directly', r.s === 403, r);
r = await call('POST', `/doi-lich/buoi/${b1.IDBuoiChup}`, { batDau: `${ngay(6)}T10:00`, lyDo: 'x' }, tNA); check('photographer cannot reschedule', r.s === 403, r);
r = await call('POST', `/doi-lich/buoi/${b1.IDBuoiChup}`, { batDau: `${ngay(6)}T10:00` }, tSale); check('reason required', r.s === 400, r);
r = await call('POST', `/doi-lich/buoi/${b1.IDBuoiChup}`, { batDau: `${ngay(6)}T18:00`, lyDo: 'x' }, tSale); check('outside opening hours rejected', r.s === 400, r);

r = await call('GET', `/doi-lich/buoi/${b1.IDBuoiChup}/khung-gio?ngay=${ngay(6)}`, null, tSale);
check('slot list for new day', r.s === 200 && r.d.thoiLuongPhut === 240 && r.d.slots.some((s) => s.trong), r.d);

// Đổi thành công
r = await call('POST', `/doi-lich/buoi/${b1.IDBuoiChup}`, { batDau: `${ngay(6)}T10:00`, lyDo: 'Khách bận công tác' }, tSale);
check('reschedule ok', r.s === 200 && r.d.thoBiGo.length === 0, r);
let [[x]] = await db.query(`SELECT BatDau, KetThuc, GhiChuPhatSinh, TrangThai FROM BuoiChup WHERE IDBuoiChup = ?`, [b1.IDBuoiChup]);
check('times updated, duration kept, reason logged', new Date(x.BatDau).getHours() === 10 && (x.KetThuc - x.BatDau) === 240 * 60000 && /Khách bận công tác/.test(x.GhiChuPhatSinh) && x.TrangThai === 'DaXepLich', x);
r = await call('GET', '/thong-bao', null, tKH); check('customer notified', r.d.ds.some((t) => /lịch chụp đã đổi/.test(t.TieuDe)), r.d.ds.slice(0, 2));
r = await call('GET', '/thong-bao', null, tNA); check('photographer notified', r.d.ds.some((t) => /Đổi lịch chụp/.test(t.TieuDe)), r.d.ds.slice(0, 2));

// Trùng phòng: xếp đơn 00003 vào phòng 2 (cùng phòng với đơn 00001), rồi dời 00001 sang đúng giờ đó
const [[na2]] = await db.query(`SELECT nv.IDNhanVien FROM NhanVien nv JOIN NguoiDung u ON u.IDNguoiDung = nv.IDNguoiDung WHERE u.Email = 'nhiepanh2@tstamp.test'`);
r = await call('PUT', `/dieu-phoi/buoi/${b3.IDBuoiChup}`, { idThoChinh: na2.IDNhanVien, idThoPhu: [], ngoaiCanh: false, idPhong: b1.IDPhong }, tQL);
check('setup: assign 00003 to same room', r.s === 200, r);
const gio3 = new Date(b3.BatDau);
r = await call('POST', `/doi-lich/buoi/${b1.IDBuoiChup}`, { batDau: `${ngay(3)}T${pad(gio3.getHours())}:00`, lyDo: 'thử trùng phòng' }, tSale);
check('room conflict rejected with suggestions', r.s === 409 && /Phòng đã dùng/.test(r.d.message) && Array.isArray(r.d.goiY), r);

// Thợ chính bị trùng ở giờ mới → gỡ, buổi về Chờ xếp lịch, Quản lý được báo
const [[b2]] = await db.query(`SELECT b.BatDau FROM BuoiChup b JOIN DonHang d ON d.IDDonHang = b.IDDonHang WHERE d.MaDonHang LIKE '%-00002' ORDER BY b.BatDau LIMIT 1`);
const g2 = new Date(b2.BatDau);
const ngay2 = `${g2.getFullYear()}-${pad(g2.getMonth() + 1)}-${pad(g2.getDate())}`;
r = await call('POST', `/doi-lich/buoi/${b3.IDBuoiChup}`, { batDau: `${ngay2}T${pad(g2.getHours())}:00`, lyDo: 'Khách đổi ngày' }, tSale);
check('main photographer conflict → removed, needs re-dispatch', r.s === 200 && r.d.thoBiGo.length === 1 && r.d.canXepLai === true, r.d);
[[x]] = await db.query(`SELECT TrangThai, (SELECT COUNT(*) FROM PhanCongChup WHERE IDBuoiChup = ?) AS n FROM BuoiChup WHERE IDBuoiChup = ?`, [b3.IDBuoiChup, b3.IDBuoiChup]);
check('session back to ChoXepLich without assignment', x.TrangThai === 'ChoXepLich' && Number(x.n) === 0, x);
r = await call('GET', '/thong-bao', null, tQL); check('manager notified to re-dispatch', r.d.ds.some((t) => /Cần xếp lại thợ/.test(t.TieuDe)), r.d.ds.slice(0, 2));

// Quy định 24 giờ trước giờ chụp cũ; ngoại lệ thời tiết chỉ dành cho Quản lý (đưa buổi 00001 về 2 giờ nữa)
await db.query(`UPDATE BuoiChup SET BatDau = DATE_ADD(NOW(), INTERVAL 2 HOUR), KetThuc = DATE_ADD(NOW(), INTERVAL 6 HOUR) WHERE IDBuoiChup = ?`, [b1.IDBuoiChup]);
r = await call('POST', `/doi-lich/buoi/${b1.IDBuoiChup}`, { batDau: `${ngay(4)}T10:00`, lyDo: 'Khách bận' }, tSale); check('< 24h before old time rejected', r.s === 409 && /24 giờ/.test(r.d.message), r);
r = await call('POST', `/doi-lich/buoi/${b1.IDBuoiChup}`, { batDau: `${ngay(4)}T10:00`, lyDo: 'Mưa', thoiTiet: true }, tSale); check('sale cannot use weather exception', r.s === 403, r);
r = await call('POST', `/doi-lich/buoi/${b1.IDBuoiChup}`, { batDau: `${ngay(4)}T10:00`, lyDo: 'Mưa bão', thoiTiet: true }, tQL); check('manager weather reschedule allowed', r.s === 200, r);

// Buổi đã bắt đầu / đơn đã chụp không đổi được
const b7 = await buoiCua('00007');
r = await call('POST', `/doi-lich/buoi/${b7.IDBuoiChup}`, { batDau: `${ngay(5)}T10:00`, lyDo: 'x' }, tQL); check('shot order cannot be rescheduled', r.s === 409, r);

// Giờ chụp buổi tối: ngoại cảnh đến 23:00, studio đến 21:00
const [[goi4h]] = await db.query(`SELECT IDGoi, ThoiLuongPhut FROM GoiDichVu WHERE SoBuoiChup = 1 AND TrangThai = 'HoatDong' AND ThoiLuongPhut = 240 LIMIT 1`);
r = await call('GET', `/don-hang/lich-trong?ngay=${ngay(9)}&idGoi=${goi4h.IDGoi}&ngoaiCanh=1`, null, tKH);
check('outdoor booking offers evening slots up to 19:00 (ends 23:00)', r.d.slots.at(-1).gio === '19:00' && r.d.slots.some((x) => x.gio === '18:00'), r.d.slots.at(-1));
r = await call('GET', `/don-hang/lich-trong?ngay=${ngay(9)}&idGoi=${goi4h.IDGoi}&ngoaiCanh=0`, null, tKH);
check('studio booking still ends at 21:00 (last start 17:00)', r.d.slots.at(-1).gio === '17:00', r.d.slots.at(-1));
r = await call('POST', '/don-hang', { idGoi: goi4h.IDGoi, buoi: [{ batDau: `${ngay(9)}T19:00`, ngoaiCanh: false }] }, tKH);
check('studio evening booking rejected', r.s === 400 && /ngoại cảnh/.test(r.d.message), r);
r = await call('POST', '/don-hang', { idGoi: goi4h.IDGoi, buoi: [{ batDau: `${ngay(9)}T19:00`, ngoaiCanh: true, diaDiem: 'Phố đi bộ Nguyễn Huệ' }] }, tKH);
check('outdoor evening booking accepted', r.s === 201 || r.s === 200, r);

// Đổi lịch buổi ngoại cảnh sang buổi tối; xếp lại vào phòng studio bị chặn
await db.query(`UPDATE BuoiChup SET DiaDiem = 'Công viên Tao Đàn', IDPhong = NULL WHERE IDBuoiChup = ?`, [b3.IDBuoiChup]);
r = await call('GET', `/doi-lich/buoi/${b3.IDBuoiChup}/khung-gio?ngay=${ngay(10)}`, null, tSale);
check('outdoor reschedule shows evening slots (90-min package: last start 21:30)', r.d.slots.at(-1).gio === '21:30' && r.d.slots.some((x) => x.gio === '20:00' && x.trong), r.d.slots.slice(-3));
r = await call('POST', `/doi-lich/buoi/${b3.IDBuoiChup}`, { batDau: `${ngay(10)}T20:00`, lyDo: 'Concept phố đêm' }, tSale);
check('outdoor evening reschedule ok', r.s === 200, r);
r = await call('PUT', `/dieu-phoi/buoi/${b3.IDBuoiChup}`, { idThoChinh: na2.IDNhanVien, idThoPhu: [], ngoaiCanh: false, idPhong: b1.IDPhong }, tQL);
check('session ending 21:30 cannot be moved into studio', r.s === 400 && /ngoại cảnh/.test(r.d.message), r);
r = await call('PUT', `/dieu-phoi/buoi/${b3.IDBuoiChup}`, { idThoChinh: na2.IDNhanVien, idThoPhu: [], ngoaiCanh: true, diaDiem: 'Công viên Tao Đàn', phutDiChuyen: 30 }, tQL);
check('evening outdoor dispatch ok', r.s === 200, r);

await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
