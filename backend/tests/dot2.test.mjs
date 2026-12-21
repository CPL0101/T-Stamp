// Kiểm thử API đợt 2: đặt lịch + giữ chỗ, công suất, thanh toán cọc qua cổng giả lập + IPN, thu tại quầy,
// điều phối lịch (trùng thợ/phòng), hủy giữ chỗ quá hạn.
// Chạy khi backend đang chạy: node --env-file=.env tests/dot2.test.mjs   (sau đó npm run seed:reset để làm sạch)
import mysql from 'mysql2/promise';
const B = process.env.API || 'http://localhost:4000/api';
let pass = 0, fail = 0;
const call = async (method, path, body, token) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch {}
  return { s: r.status, d };
};
const check = (name, cond, info) => { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, JSON.stringify(info)); } };
const login = async (email) => (await call('POST', '/auth/dang-nhap', { email, matKhau: 'Tstamp@2026' })).d.token;
const pad = (n) => String(n).padStart(2, '0');
const d = new Date(Date.now() + 20 * 86400000);
const NGAY = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

const tKH = await login('khach@tstamp.test'), tKH2 = await login('khach4@tstamp.test');
const tSale = await login('sale@tstamp.test'), tQL = await login('quanly@tstamp.test'), tNA = await login('nhiepanh@tstamp.test');

let r = await call('GET', `/don-hang/lich-trong?ngay=${NGAY}&idGoi=1`, null, tKH);
check('lich trong: slots 08:00..17:00 for 240 min', r.s === 200 && r.d.slots[0].gio === '08:00' && r.d.slots.at(-1).gio === '17:00' && r.d.slots.every(x => x.trong), r.d);
r = await call('POST', '/don-hang', { idGoi: 1, buoi: [{ batDau: `${NGAY}T07:00` }] }, tKH); check('outside hours rejected', r.s === 400, r);
const homNay = new Date(Date.now() + 3 * 3600000); homNay.setMinutes(0);
r = await call('POST', '/don-hang', { idGoi: 3, buoi: [{ batDau: `${homNay.getFullYear()}-${pad(homNay.getMonth()+1)}-${pad(homNay.getDate())}T${pad(Math.max(8, Math.min(homNay.getHours(), 19)))}:00` }] }, tKH); check('< 24h rejected', r.s === 400, r);
r = await call('POST', '/don-hang', { idGoi: 2, buoi: [{ batDau: `${NGAY}T09:00` }] }, tKH); check('wrong number of sessions', r.s === 400 && /2 buổi/.test(r.d.message), r);

// Đơn A: khách tự đặt gói 1, 09:00, có phụ trợ
r = await call('POST', '/don-hang', { idGoi: 1, buoi: [{ batDau: `${NGAY}T09:00` }], phuTro: [{ id: 1, soLuong: 1 }, { id: 3, soLuong: 5 }], choPhepPortfolio: true }, tKH);
check('book order A', r.s === 201, r); const A = r.d.idDonHang;
r = await call('GET', `/don-hang/${A}`, null, tKH);
check('A detail: ChoCoc, total = 12tr + 1.5tr + 500k', r.d.TrangThai === 'ChoCoc' && r.d.taiChinh.tongGiaTri === 14000000 && r.d.taiChinh.tienCoc === 4200000, r.d.taiChinh);
r = await call('GET', `/don-hang/${A}`, null, tKH2); check('other customer cannot view', r.s === 403, r);
r = await call('GET', `/don-hang/${A}`, null, tNA); check('photographer cannot view order', r.s === 403, r);

// Thanh toán cọc qua cổng
r = await call('POST', `/thanh-toan/don/${A}/tao-giao-dich`, {}, tKH); check('create gateway tx', r.s === 201 && r.d.soTien === 4200000 && r.d.loai === 'Coc', r);
const ma = r.d.maGiaoDich;
r = await call('GET', `/cong-gia-lap/${ma}`); check('gateway info', r.s === 200 && r.d.MaDonHang, r);
r = await call('POST', '/thanh-toan/ipn', { maGiaoDich: ma, soTien: 4200000, ketQua: '00', thoiGian: 'x', chuKy: 'sai' }); check('IPN bad signature rejected', r.d.RspCode === '97', r);
r = await call('POST', `/cong-gia-lap/${ma}/ket-qua`, { thanhCong: true }); check('gateway pays -> IPN 00', r.d.ipn.RspCode === '00', r);
r = await call('POST', `/cong-gia-lap/${ma}/ket-qua`, { thanhCong: true }); check('IPN replay not double-counted', r.d.ipn.RspCode === '02', r);
r = await call('GET', `/don-hang/${A}`, null, tKH);
check('A now DaCoc, paid 4.2tr once', r.d.TrangThai === 'DaCoc' && r.d.taiChinh.daThanhToan === 4200000 && r.d.lichSu.length === 2, r.d.taiChinh);

// Đơn B (Sale tạo hộ cho khách 3) cùng giờ, thu tại quầy
const kh3 = (await call('GET', '/khach-hang?q=0912000003', null, tSale)).d[0];
r = await call('POST', '/don-hang', { idKhachHang: kh3.IDKhachHang, idGoi: 1, buoi: [{ batDau: `${NGAY}T10:00` }] }, tSale); check('sale books for customer B', r.s === 201, r); const Bd = r.d.idDonHang;
r = await call('POST', `/thanh-toan/don/${Bd}/thu-tai-quay`, { soTien: 99000000, phuongThuc: 'TienMat' }, tSale); check('over-collect rejected', r.s === 400, r);
r = await call('POST', `/thanh-toan/don/${Bd}/thu-tai-quay`, { soTien: 1000000, phuongThuc: 'TienMat' }, tSale); check('partial deposit', r.s === 201, r);
r = await call('GET', `/don-hang/${Bd}`, null, tSale); check('B still ChoCoc after partial', r.d.TrangThai === 'ChoCoc', r.d.TrangThai);
r = await call('POST', `/thanh-toan/don/${Bd}/thu-tai-quay`, { soTien: 2600000, phuongThuc: 'ChuyenKhoan' }, tSale); check('rest of deposit', r.s === 201, r); const idTT = r.d.idThanhToan;
r = await call('GET', `/don-hang/${Bd}`, null, tSale); check('B DaCoc', r.d.TrangThai === 'DaCoc' && r.d.IDNhanVienTao, r.d.TrangThai);
r = await call('GET', `/thanh-toan/${idTT}/phieu-thu`, null, tSale); check('receipt', r.s === 200 && r.d.congNo.conLai === 8400000, r.d?.congNo);

// Công suất: 2 nhiếp ảnh viên, A (09–13) và B (10–14) đã chiếm => 11:00 hết thợ
r = await call('GET', `/don-hang/lich-trong?ngay=${NGAY}&idGoi=1`, null, tKH);
check('11:00 full (no photographer)', r.d.slots.find(x => x.gio === '11:00').trong === false && r.d.slots.find(x => x.gio === '14:00').trong === true, r.d.slots.map(x => x.gio + (x.trong ? '+' : '-')).join(' '));
r = await call('POST', '/don-hang', { idGoi: 3, buoi: [{ batDau: `${NGAY}T11:00`, ngoaiCanh: true, diaDiem: 'Hồ Con Rùa' }] }, tKH2); check('booking into full slot 409', r.s === 409, r);

// Điều phối
r = await call('GET', `/dieu-phoi?tu=${NGAY}&den=${NGAY}`, null, tQL); check('dieu phoi list', r.s === 200 && r.d.buoi.length === 2 && r.d.nhiepAnh.length === 2, r.d?.buoi?.length);
const [bA, bB] = [r.d.buoi.find(x => x.IDDonHang === A), r.d.buoi.find(x => x.IDDonHang === Bd)];
const [na1, na2] = r.d.nhiepAnh.map(x => x.IDNhanVien);
r = await call('PUT', `/dieu-phoi/buoi/${bA.IDBuoiChup}`, { idThoChinh: na1, idPhong: 1 }, tQL); check('assign A', r.s === 200 && /Đã xếp lịch/.test(r.d.message), r);
r = await call('PUT', `/dieu-phoi/buoi/${bB.IDBuoiChup}`, { idThoChinh: na1, idPhong: 2 }, tQL); check('same photographer overlap 409', r.s === 409 && r.d.trung?.length, r);
r = await call('PUT', `/dieu-phoi/buoi/${bB.IDBuoiChup}`, { idThoChinh: na2, idPhong: 1 }, tQL); check('same room overlap 409', r.s === 409, r);
r = await call('PUT', `/dieu-phoi/buoi/${bB.IDBuoiChup}`, { idThoChinh: na2, idPhong: 4 }, tQL); check('room under maintenance rejected', r.s === 400, r);
r = await call('PUT', `/dieu-phoi/buoi/${bB.IDBuoiChup}`, { idThoChinh: na2, idPhong: 2 }, tQL); check('assign B ok', r.s === 200, r);
r = await call('GET', `/don-hang/${A}`, null, tKH); check('A DaXepLich with room', r.d.TrangThai === 'DaXepLich' && r.d.buoiChup[0].TenPhong && r.d.buoiChup[0].PhanCong.length === 1, r.d.TrangThai);
r = await call('GET', '/thong-bao', null, tNA); check('photographer notified', r.d.ds.some(x => x.LoaiThongBao === 'GiaoViec'), r.d);
r = await call('GET', '/thong-bao', null, tKH); check('customer notified', r.d.chuaDoc >= 3, r.d.chuaDoc);
r = await call('PUT', `/dieu-phoi/buoi/${bA.IDBuoiChup}`, { idThoChinh: na1, idPhong: 1 }, tSale); check('sale cannot dispatch', r.s === 403, r);

// Hủy giữ chỗ quá hạn (cron XL09)
r = await call('POST', '/don-hang', { idGoi: 3, buoi: [{ batDau: `${NGAY}T18:00` }] }, tKH2); const C = r.d.idDonHang;
const db = await mysql.createConnection({ host: process.env.DB_HOST, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASSWORD, database: process.env.DB_NAME || 'tstamp', allowPublicKeyRetrieval: true });
await db.query(`UPDATE DonHang SET HanGiuCho = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE IDDonHang = ?`, [C]);
r = await call('POST', `/thanh-toan/don/${C}/tao-giao-dich`, {}, tKH2); check('expired hold cannot pay', r.s === 409, r);
await new Promise(res => setTimeout(res, 61000));
r = await call('GET', `/don-hang/${C}`, null, tKH2); check('cron cancelled expired order', r.d.TrangThai === 'DaHuy' && r.d.buoiChup.every(b => b.TrangThai === 'Huy'), r.d.TrangThai);
await db.end();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
