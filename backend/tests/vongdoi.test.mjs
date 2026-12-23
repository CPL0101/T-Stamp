// Kiểm thử trọn vòng đời một đơn mới trong một lần chạy, không chờ đến ngày chụp (nút demo "Tua đến giờ chụp"):
// đặt lịch → cọc → xếp lịch → tua → chụp → tải và gửi ảnh → chọn ảnh → album → duyệt → tất toán → xuất file → bàn giao → đánh giá.
import sharp from 'sharp';
const B = process.env.API || 'http://localhost:4000/api';
const GOC = B.replace(/\/api$/, '');
let pass = 0, fail = 0;
const call = async (method, path, body, token) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch {}
  return { s: r.status, d };
};
const check = (name, cond, info) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, JSON.stringify(info)?.slice(0, 400)); } };
const login = async (u) => (await call('POST', '/demo/dang-nhap-nhanh', { email: `${u}@tstamp.test` })).d.token;
const [tKH, tQL, tSale, tNA, tNA2, tHK] = await Promise.all(['khach2', 'quanly', 'sale', 'nhiepanh', 'nhiepanh2', 'hauky'].map(login));

const goi = (await call('GET', '/goi')).d;
const g = (goi.goi || goi).find((x) => x.TenGoi === 'Kỷ yếu cá nhân');
// Tìm ngày còn trống (các bộ kiểm thử khác có thể đã chiếm khung giờ)
let r;
for (let i = 15; i < 29; i++) {
  const ngay = new Date(Date.now() + i * 86400000); ngay.setHours(10, 0, 0, 0);
  r = await call('POST', '/don-hang', { idGoi: g.IDGoi, buoi: [{ batDau: ngay.toISOString() }] }, tKH);
  if (r.s !== 409) break;
}
check('book weeks ahead', r.s === 201, r);
const D = r.d.idDonHang;
const don = async () => (await call('GET', `/don-hang/${D}`, null, tSale)).d;
const tra = async () => {
  const x = await call('POST', `/thanh-toan/don/${D}/tao-giao-dich`, {}, tKH);
  const ma = JSON.stringify(x.d).match(/TS\d{15,}/)?.[0];
  return call('POST', `/cong-gia-lap/${ma}/ket-qua`, { thanhCong: true });
};
r = await tra(); check('deposit paid', r.d?.ipn?.RspCode === '00', r);
const iso = (d) => d.toISOString().slice(0, 10);
const dp = (await call('GET', `/dieu-phoi?tu=${iso(new Date())}&den=${iso(new Date(Date.now() + 30 * 86400000))}`, null, tQL)).d;
const buoi = dp.buoi.find((b) => b.IDDonHang === D), BU = buoi.IDBuoiChup;
r = await call('POST', `/demo/buoi/${BU}/den-gio`, null, tNA); check('cannot skip time before being assigned', r.s === 404, r);
r = await call('PUT', `/dieu-phoi/buoi/${BU}`, { idThoChinh: dp.nhiepAnh.find((n) => n.HoTen === 'Phạm Đức Anh').IDNhanVien, idPhong: 1 }, tQL);
check('scheduled', r.s === 200 && (await don()).TrangThai === 'DaXepLich', r);

r = await call('PATCH', `/lich-chup/${BU}/trang-thai`, { trangThai: 'DangChup' }, tNA); check('30-minute rule still enforced', r.s === 409, r);
const lich = async () => (await call('GET', '/lich-chup', null, tNA)).d.find((b) => b.IDBuoiChup === BU);
let b = await lich(); check('time skip offered', b.coTheTua === true && b.coTheBatDau === false, b);
const phut = (x) => (new Date(x.KetThuc) - new Date(x.BatDau)) / 60000, thoiLuong = phut(b);
r = await call('POST', `/demo/buoi/${BU}/den-gio`, null, tNA2); check('other photographer cannot skip time', r.s === 404, r);
r = await call('POST', `/demo/buoi/${BU}/den-gio`, null, tSale); check('sale cannot skip time', r.s === 403, r);
r = await call('POST', `/demo/buoi/${BU}/den-gio`, null, tNA); check('skip to shoot time', r.s === 200, r);
b = await lich();
check('session moved to now, duration kept', Math.abs(new Date(b.BatDau) - Date.now()) < 120000 && phut(b) === thoiLuong && b.coTheBatDau && !b.coTheTua, b);
r = await call('PATCH', `/lich-chup/${BU}/trang-thai`, { trangThai: 'DangChup' }, tNA); check('start right after skip', r.s === 200, r);
r = await call('POST', `/demo/buoi/${BU}/den-gio`, null, tNA); check('cannot skip a started session', r.s === 409, r);

const ten = ['A1.jpg', 'A2.jpg', 'A3.jpg'];
for (const k of (await call('POST', `/lich-chup/${BU}/anh/xin-url`, { files: ten.map((t) => ({ ten: t, kichThuoc: 9, loai: 'image/jpeg' })) }, tNA)).d.ketQua) {
  await fetch(GOC + k.uploadUrl, { method: 'PUT', body: await sharp({ create: { width: 900, height: 600, channels: 3, background: '#90a0b0' } }).jpeg().toBuffer() });
  await call('POST', `/lich-chup/${BU}/anh/xac-nhan`, { ten: k.ten, key: k.key }, tNA);
}
r = await call('PATCH', `/lich-chup/${BU}/trang-thai`, { trangThai: 'HoanThanh' }, tNA); check('finish shoot', r.s === 200, r);
r = await call('POST', `/lich-chup/${BU}/gui-anh`, null, tNA); check('send photos', r.s === 200, r);
for (let i = 0; i < 30 && (await don()).TrangThai !== 'DaChup'; i++) await new Promise((x) => setTimeout(x, 200));
const ca = (await call('GET', `/chon-anh/don/${D}`, null, tKH)).d; check('customer can choose photos', ca.anh?.length === 3, ca);
for (const a of ca.anh) await call('POST', `/chon-anh/phien/${ca.phien.IDPhienChon}/chon`, { idAnh: a.IDAnh }, tKH);
r = await call('POST', `/chon-anh/phien/${ca.phien.IDPhienChon}/chot`, null, tKH); check('lock selection', r.d?.sangHauKy === true, r);

const pc = (await call('GET', '/album/phan-cong', null, tQL)).d;
const al = pc.albums.find((a) => a.MaDonHang === ca.don.MaDonHang).IDAlbum;
r = await call('PUT', `/album/${al}/phan-cong`, { idNhanVien: pc.hauKy.find((n) => n.HoTen === 'Đặng Bảo Ngọc').IDNhanVien }, tQL); check('assign album', r.s === 200, r);
const { keys } = (await call('POST', `/album/${al}/tao-trang-mau`, null, tHK)).d;
r = await call('POST', `/album/${al}/phien-ban`, { keys }, tHK); check('draft uploaded', r.s === 200, r);
r = await call('GET', `/album/${al}`, null, tKH);
const pb = JSON.stringify(r.d).match(/"IDPhienBan":(\d+)/)?.[1];
r = await call('POST', `/album/phien-ban/${pb}/duyet`, null, tKH); check('album approved', r.s === 200 && (await don()).TrangThai === 'ChoTatToan', r);
r = await tra(); check('settled', r.d?.ipn?.RspCode === '00', r);
r = await call('POST', `/hoan-tat/album/${al}/xuat-file`, null, tHK); check('exported → Đang in', r.s === 200 && (await don()).TrangThai === 'DangIn', r);
r = await call('POST', `/hoan-tat/don/${D}/ban-giao`, null, tSale); check('handed over → Hoàn thành', r.s === 200 && (await don()).TrangThai === 'HoanThanh', r);
r = await call('POST', `/hoan-tat/don/${D}/danh-gia`, { soSao: 5, noiDung: 'Tuyệt vời' }, tKH); check('reviewed', r.s === 201, r);

// Gói hai buổi: mới xếp một buổi thì chưa bắt đầu, chưa tua được và trang phải nói rõ lý do
const vip = (goi.goi || goi).find((x) => x.SoBuoiChup === 2);
for (let i = 12; i < 28; i++) {
  const luc = (n) => { const d = new Date(Date.now() + n * 86400000); d.setHours(10, 0, 0, 0); return d.toISOString(); };
  r = await call('POST', '/don-hang', { idGoi: vip.IDGoi, buoi: [i, i + 1].map((n) => ({ batDau: luc(n), ngoaiCanh: true, diaDiem: 'Công viên' })) }, tKH);
  if (r.s !== 409) break;
}
check('book two-session package', r.s === 201, r);
const D2 = r.d.idDonHang;
r = await call('POST', `/thanh-toan/don/${D2}/tao-giao-dich`, {}, tKH);
await call('POST', `/cong-gia-lap/${JSON.stringify(r.d).match(/TS\d{15,}/)[0]}/ket-qua`, { thanhCong: true });
const [b1, b2] = (await call('GET', `/don-hang/${D2}`, null, tQL)).d.buoiChup.map((x) => x.IDBuoiChup);
const xep = (id) => call('PUT', `/dieu-phoi/buoi/${id}`, { idThoChinh: dp.nhiepAnh.find((n) => n.HoTen === 'Phạm Đức Anh').IDNhanVien, ngoaiCanh: true, diaDiem: 'Công viên', phutDiChuyen: 0 }, tQL);
const xem = async () => (await call('GET', '/lich-chup', null, tNA)).d.find((x) => x.IDBuoiChup === b1);
r = await xep(b1); b = await xem();
check('one of two scheduled: reason given, no skip', r.s === 200 && b?.TrangThaiDon === 'DaCoc' && Number(b.SoBuoiChoXep) === 1 && !b.coTheTua && !b.coTheBatDau, [r, b]);
r = await call('PATCH', `/lich-chup/${b1}/trang-thai`, { trangThai: 'DangChup' }, tNA);
check('start refused with the reason', r.s === 409 && /chưa xếp lịch/.test(r.d?.message || r.d?.error || JSON.stringify(r.d)), r);
r = await xep(b2); b = await xem();
check('both scheduled: skip offered', r.s === 200 && b.TrangThaiDon === 'DaXepLich' && Number(b.SoBuoiChoXep) === 0 && b.coTheTua, [r, b]);
r = await call('POST', `/demo/buoi/${b1}/den-gio`, null, tNA);
r = await call('PATCH', `/lich-chup/${b1}/trang-thai`, { trangThai: 'DangChup' }, tNA); check('two-session order starts after skip', r.s === 200, r);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
