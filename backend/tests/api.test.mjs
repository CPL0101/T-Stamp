// Kiểm thử API đợt 1 (đăng nhập, khóa tài khoản, đăng ký + OTP, quản lý nhân viên, phân quyền).
// Chạy khi backend đang chạy: npm run test:api  (lưu ý: tạo thêm dữ liệu thử; chạy npm run seed:reset để làm sạch)
const B = process.env.API || 'http://localhost:4000/api';
let pass = 0, fail = 0;
async function call(method, path, body, token) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let d = null; try { d = await r.json(); } catch {}
  return { s: r.status, d };
}
function check(name, cond, info) { if (cond) { pass++; console.log('PASS', name); } else { fail++; console.log('FAIL', name, JSON.stringify(info)); } }
const PW = 'Tstamp@2026';

let r = await call('GET', '/health'); check('health', r.s === 200, r);
r = await call('POST', '/auth/dang-nhap', { email: 'quanly@tstamp.test', matKhau: PW });
check('login quanly', r.s === 200 && r.d.user.vaiTro === 'QuanLy' && r.d.user.trangChu === '/quan-tri', r);
const tQL = r.d.token;
r = await call('GET', '/auth/me', null, tQL); check('me', r.s === 200 && r.d.hoTen === 'Nguyễn Minh Quân', r);
r = await call('GET', '/goi'); check('goi: 5 active packages', r.s === 200 && r.d.length === 5, r.d?.length);
r = await call('GET', '/goi/phu-tro'); check('phu tro 6', r.d.length === 6, r.d?.length);
r = await call('GET', '/nhan-vien', null, tQL); check('list staff (QL)', r.s === 200 && r.d.length === 7, r.d?.length);
r = await call('POST', '/auth/dang-nhap', { email: 'sale@tstamp.test', matKhau: PW }); const tSale = r.d.token;
r = await call('GET', '/nhan-vien', null, tSale); check('sale forbidden on staff', r.s === 403, r);
r = await call('GET', '/nhan-vien'); check('no token 401', r.s === 401, r);

// lock after 5 wrong
for (let i = 1; i <= 4; i++) { r = await call('POST', '/auth/dang-nhap', { email: 'khach3@tstamp.test', matKhau: 'sai12345' }); }
check('4th wrong shows remaining', r.s === 401 && /còn 1 lần/.test(r.d.message), r);
r = await call('POST', '/auth/dang-nhap', { email: 'khach3@tstamp.test', matKhau: 'sai12345' }); check('5th wrong locks', r.s === 423, r);
r = await call('POST', '/auth/dang-nhap', { email: 'khach3@tstamp.test', matKhau: PW }); check('locked even with right pw', r.s === 423, r);

// create staff + activation
const em = `nv${Date.now()}@example.test`;
r = await call('POST', '/nhan-vien', { hoTen: 'Nhân viên Test', email: em, soDienThoai: '09' + String(Date.now()).slice(-8), boPhan: 'Sale' }, tQL);
check('create staff', r.s === 201 && r.d.linkKichHoatDemo, r);
const tok = new URL(r.d.linkKichHoatDemo).searchParams.get('token');
r = await call('GET', '/auth/kiem-tra-token?token=' + tok); check('token check activate', r.s === 200 && r.d.mucDich === 'activate', r);
r = await call('POST', '/auth/dat-mat-khau', { token: tok, matKhau: 'short' }); check('weak pw rejected', r.s === 400, r);
r = await call('POST', '/auth/dat-mat-khau', { token: tok, matKhau: 'MatKhau123' }); check('set pw', r.s === 200, r);
r = await call('POST', '/auth/dat-mat-khau', { token: tok, matKhau: 'MatKhau456' }); check('token single-use', r.s === 400, r);
r = await call('POST', '/auth/dang-nhap', { email: em, matKhau: 'MatKhau123' }); check('new staff login', r.s === 200 && r.d.user.vaiTro === 'Sale', r);
const tNew = r.d.token;
r = await call('GET', '/nhan-vien', null, tQL); const nv = r.d.find(x => x.Email === em);
r = await call('PATCH', `/nhan-vien/${nv.IDNhanVien}/vai-tro`, { vaiTro: 'HauKy' }, tQL); check('change role', r.s === 200, r);
r = await call('GET', '/auth/me', null, tNew); check('role effective next login (old token keeps Sale)', r.d.vaiTro === 'Sale', r);
r = await call('POST', '/auth/dang-nhap', { email: em, matKhau: 'MatKhau123' }); check('relogin gets HauKy', r.d.user.vaiTro === 'HauKy' && r.d.user.trangChu === '/quan-tri/album', r);
r = await call('PATCH', `/nhan-vien/${nv.IDNhanVien}/vo-hieu-hoa`, null, tQL); check('disable', r.s === 200, r);
r = await call('GET', '/auth/me', null, tNew); check('disabled token rejected', r.s === 401, r);
r = await call('POST', '/auth/dang-nhap', { email: em, matKhau: 'MatKhau123' }); check('disabled cannot login', r.s === 403, r);
r = await call('PATCH', `/nhan-vien/${nv.IDNhanVien}/kich-hoat-lai`, null, tQL); check('reactivate', r.s === 200, r);
r = await call('GET', '/nhan-vien', null, tQL); const me = r.d.find(x => x.Email === 'quanly@tstamp.test');
r = await call('PATCH', `/nhan-vien/${me.IDNhanVien}/vo-hieu-hoa`, null, tQL); check('cannot disable self', r.s === 400, r);

// register
const sdt = '08' + String(Date.now()).slice(-8);
r = await call('POST', '/auth/dang-ky', { email: 'a@b', hoTen: 'X', soDienThoai: sdt, matKhau: 'abc12345', xacNhanMatKhau: 'abc12345', dongYDieuKhoan: true }); check('bad email', r.s === 400, r);
r = await call('POST', '/auth/dang-ky', { email: `kh${Date.now()}@example.test`, hoTen: 'Khách Mới', soDienThoai: sdt, matKhau: 'abc12345', xacNhanMatKhau: 'abc12345' }); check('consent required', r.s === 400, r);
r = await call('POST', '/auth/dang-ky', { email: `kh${Date.now()}@example.test`, hoTen: 'Khách Mới', soDienThoai: sdt, matKhau: 'abc12345', xacNhanMatKhau: 'abc12345', dongYDieuKhoan: true }); check('register ok', r.s === 201 && r.d.user.vaiTro === 'KhachHang', r);
r = await call('POST', '/auth/dang-ky', { email: `kh2${Date.now()}@example.test`, hoTen: 'Trùng', soDienThoai: sdt, matKhau: 'abc12345', xacNhanMatKhau: 'abc12345', dongYDieuKhoan: true }); check('dup phone', r.s === 409, r);
const reg = { email: `yen${Date.now()}@example.test`, hoTen: 'Đỗ Hải Yến', soDienThoai: '0912000099', matKhau: 'abc12345', xacNhanMatKhau: 'abc12345', dongYDieuKhoan: true };
r = await call('POST', '/auth/dang-ky', reg); check('otp requested', r.s === 202 && r.d.otpDemo, r);
const otp = r.d.otpDemo;
r = await call('POST', '/auth/dang-ky', { ...reg, otp: '000000' }); check('wrong otp', r.s === 400, r);
r = await call('POST', '/auth/dang-ky', { ...reg, otp }); check('otp links old profile', r.s === 201 && r.d.lienKetHoSoCu === true && r.d.user.hoTen === 'Đỗ Hải Yến', r);

// forgot pw + demo
r = await call('POST', '/auth/quen-mat-khau', { email: 'khach@tstamp.test' }); check('forgot', r.s === 200, r);
r = await call('GET', '/demo/tai-khoan'); check('demo accounts', r.s === 200 && r.d.length >= 11, r.d?.length);
r = await call('POST', '/demo/dang-nhap-nhanh', { email: 'hauky@tstamp.test' }); check('demo quick login', r.s === 200 && r.d.user.vaiTro === 'HauKy', r);
r = await call('POST', '/demo/dang-nhap-nhanh', { email: em }); check('demo rejects non-demo', r.s === 400, r);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
