// Kiểm thử API đợt 3: lịch chụp của nhiếp ảnh viên (XL14), phụ phí + duyệt (XL25), tải ảnh + preview watermark (XL15),
// chọn ảnh, chốt, mở lại (XL16). Dùng dữ liệu mẫu: đơn Gia đình chụp hôm nay (khach3), đơn Kỷ yếu đang chọn ảnh (khach).
// Chạy khi backend đang chạy trên CSDL vừa reset: API=... node tests/dot3.test.mjs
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
const login = async (email) => (await call('POST', '/auth/dang-nhap', { email, matKhau: 'Tstamp@2026' })).d.token;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const jpeg = () => sharp({ create: { width: 1200, height: 800, channels: 3, background: '#a0b0c0' } }).jpeg().toBuffer();

const tNA = await login('nhiepanh@tstamp.test'), tNA2 = await login('nhiepanh2@tstamp.test');
const tQL = await login('quanly@tstamp.test'), tSale = await login('sale@tstamp.test');
const tKH = await login('khach@tstamp.test'), tKH3 = await login('khach3@tstamp.test');

// ---------------------------------------------------------------- XL14 lịch chụp
let r = await call('GET', '/lich-chup', null, tSale); check('sale cannot open photographer schedule', r.s === 403, r);
r = await call('GET', '/lich-chup', null, tNA);
check('photographer sees own sessions', r.s === 200 && r.d.length >= 2, r.d);
const homNay = r.d.find((b) => b.TenGoi === 'Gia đình' && b.TrangThai === 'DaXepLich');
check('today session can start (within 30 min)', homNay?.coTheBatDau === true, homNay);
const ID = homNay.IDBuoiChup, DON = homNay.IDDonHang;
r = await call('GET', '/lich-chup', null, tNA2); check('other photographer does not see it', !r.d.some((b) => b.IDBuoiChup === ID), r.d.length);
r = await call('PATCH', `/lich-chup/${ID}/trang-thai`, { trangThai: 'DangChup' }, tNA2); check('unassigned photographer blocked', r.s === 404, r);
r = await call('PATCH', `/lich-chup/${ID}/trang-thai`, { trangThai: 'HoanThanh' }, tNA); check('cannot finish before starting', r.s === 409, r);
r = await call('POST', `/lich-chup/${ID}/anh/xin-url`, { files: [{ ten: 'a.jpg', kichThuoc: 1000, loai: 'image/jpeg' }] }, tNA); check('upload blocked before start', r.s === 409, r);
const xa = (await call('GET', '/lich-chup', null, tNA)).d.find((b) => b.TrangThai === 'DaXepLich' && !b.coTheBatDau);
if (xa) { r = await call('PATCH', `/lich-chup/${xa.IDBuoiChup}/trang-thai`, { trangThai: 'DangChup' }, tNA); check('future session cannot start early', r.s === 409, r); }
r = await call('PATCH', `/lich-chup/${ID}/trang-thai`, { trangThai: 'DangChup' }, tNA); check('start session', r.s === 200, r);

// Phụ phí: bắt buộc ghi chú phát sinh
r = await call('POST', `/lich-chup/${ID}/phu-phi`, { lyDo: 'Thêm 1 bộ trang phục', soTien: 300000 }, tNA); check('surcharge needs incident note', r.s === 400, r);
r = await call('POST', `/lich-chup/${ID}/phu-phi`, { lyDo: 'Thêm 1 bộ trang phục', soTien: -5, ghiChuPhatSinh: 'x' }, tNA); check('surcharge amount validated', r.s === 400, r);
r = await call('POST', `/lich-chup/${ID}/phu-phi`, { lyDo: 'Thêm 1 bộ trang phục', soTien: 300000, ghiChuPhatSinh: 'Khách muốn thêm áo dài' }, tNA); check('surcharge proposed', r.s === 201, r);
r = await call('GET', `/don-hang/${DON}`, null, tSale);
const tongTruoc = r.d.taiChinh.tongGiaTri;
check('pending surcharge not in total', tongTruoc === 3500000, r.d.taiChinh);

// ---------------------------------------------------------------- XL15 tải ảnh
r = await call('POST', `/lich-chup/${ID}/anh/xin-url`, { files: [
  { ten: 'IMG_001.jpg', kichThuoc: 50000, loai: 'image/jpeg' }, { ten: 'IMG_002.png', kichThuoc: 100, loai: 'image/png' },
  { ten: 'img_001.JPG', kichThuoc: 100, loai: 'image/jpeg' }, { ten: 'IMG_003.jpg', kichThuoc: 999 * 1024 * 1024, loai: 'image/jpeg' },
  { ten: 'IMG_004.jpeg', kichThuoc: 100, loai: 'image/jpeg' }] }, tNA);
const kq = r.d.ketQua;
check('presign: ok / wrong type / duplicate / too big', r.s === 200 && kq[0].trangThai === 'ok' && kq[1].trangThai === 'loi' && kq[2].trangThai === 'trung' && kq[3].trangThai === 'loi' && kq[4].trangThai === 'ok', kq);
const sai = kq[0].uploadUrl.replace(/sig=[^&]+/, 'sig=abc');
let up = await fetch(GOC + sai, { method: 'PUT', body: await jpeg() }); check('upload with bad signature rejected', up.status === 403, up.status);
up = await fetch(GOC + kq[0].uploadUrl, { method: 'PUT', body: await jpeg() }); check('upload via signed URL', up.status === 200, up.status);
up = await fetch(GOC + kq[4].uploadUrl, { method: 'PUT', body: Buffer.from('khong phai anh') }); check('upload fake file bytes', up.status === 200, up.status);
r = await call('POST', `/lich-chup/${ID}/anh/xac-nhan`, { ten: 'IMG_004.jpeg', key: kq[4].key }, tNA); check('non-JPEG content rejected', r.s === 400, r);
r = await call('POST', `/lich-chup/${ID}/anh/xac-nhan`, { ten: 'IMG_001.jpg', key: 'don/1/buoi/1/goc/x.jpg' }, tNA); check('foreign key path rejected', r.s === 400, r);
r = await call('POST', `/lich-chup/${ID}/anh/xac-nhan`, { ten: 'IMG_001.jpg', key: kq[0].key }, tNA); check('confirm upload', r.s === 201, r);
r = await call('POST', `/lich-chup/${ID}/anh/xac-nhan`, { ten: 'IMG_001.jpg', key: kq[0].key }, tNA); check('confirm same name twice rejected', r.s === 409, r);
let anh;
for (let i = 0; i < 20; i++) { anh = (await call('GET', `/lich-chup/${ID}/anh`, null, tNA)).d; if (anh.anh.every((a) => !a.dangXuLy)) break; await sleep(300); }
check('preview generated', anh.anh.length === 1 && !anh.anh[0].dangXuLy && anh.anh[0].preview, anh);
const pv = await fetch(GOC + anh.anh[0].preview);
const meta = await sharp(Buffer.from(await pv.arrayBuffer())).metadata();
check('preview served, resized to max 1600 px', pv.status === 200 && pv.headers.get('content-type') === 'image/jpeg' && Math.max(meta.width, meta.height) <= 1600, meta.width);
const het = await fetch(GOC + anh.anh[0].preview.replace(/exp=\d+/, 'exp=1000'));
check('expired signed URL rejected', het.status === 403, het.status);

// Hoàn thành buổi → đơn Đã chụp, mở phiên chọn ảnh
r = await call('PATCH', `/lich-chup/${ID}/trang-thai`, { trangThai: 'HoanThanh' }, tNA); check('finish → order Đã chụp', r.s === 200 && r.d.daChup === true, r);
r = await call('GET', `/don-hang/${DON}`, null, tSale);
check('order DaChup, selection session created with quota 20', r.d.TrangThai === 'DaChup' && r.d.phienChonAnh.length === 1 && r.d.phienChonAnh[0].SoAnhDuocChon === 20, r.d.phienChonAnh);
r = await call('POST', `/lich-chup/${ID}/anh/xin-url`, { files: [{ ten: 'late.jpg', kichThuoc: 10, loai: 'image/jpeg' }] }, tNA); check('no more uploads after Đã chụp', r.s === 409, r);

// ---------------------------------------------------------------- XL25 duyệt phụ phí
r = await call('GET', '/phu-phi?trangThai=ChoDuyet', null, tSale); check('sale cannot approve surcharges', r.s === 403, r);
r = await call('GET', '/phu-phi?trangThai=ChoDuyet', null, tQL);
const ppMoi = r.d.find((p) => p.IDDonHang === DON), ppCu = r.d.find((p) => p.IDDonHang !== DON);
check('manager sees pending surcharges', !!ppMoi && !!ppCu, r.d);
r = await call('POST', `/phu-phi/${ppCu.IDPhuPhi}/tu-choi`, {}, tQL); check('reject requires reason', r.s === 400, r);
r = await call('POST', `/phu-phi/${ppCu.IDPhuPhi}/tu-choi`, { lyDo: 'Đã bao gồm trong gói' }, tQL); check('reject surcharge', r.s === 200, r);
r = await call('POST', `/phu-phi/${ppMoi.IDPhuPhi}/duyet`, {}, tQL); check('approve surcharge', r.s === 200 && r.d.taiChinh.tongGiaTri === tongTruoc + 300000, r.d);
r = await call('POST', `/phu-phi/${ppMoi.IDPhuPhi}/duyet`, {}, tQL); check('cannot approve twice', r.s === 409, r);

// ---------------------------------------------------------------- XL16 chọn ảnh
r = await call('GET', `/chon-anh/don/${DON}`, null, tKH3);
check('customer sees previews only', r.s === 200 && r.d.anh.length === 1 && !JSON.stringify(r.d).includes('/goc/'), r.d);
const phien3 = r.d.phien.IDPhienChon, anh3 = r.d.anh[0].IDAnh;
r = await call('GET', `/chon-anh/don/${DON}`, null, tKH); check('other customer cannot view photos', r.s === 403, r);
r = await call('POST', `/chon-anh/phien/${phien3}/chot`, {}, tKH3); check('cannot lock empty list', r.s === 400, r);
r = await call('POST', `/chon-anh/phien/${phien3}/chon`, { idAnh: anh3 }, tKH); check('cannot use another customer session', r.s === 404, r);

// Đơn Kỷ yếu mẫu của khach: hạn mức 15, đã chọn 5
const ds = (await call('GET', '/don-hang', null, tKH)).d;
const ky = ds.find((d) => d.TrangThai === 'DaChup');
r = await call('GET', `/chon-anh/don/${ky.IDDonHang}`, null, tKH);
const P = r.d.phien.IDPhienChon, chua = r.d.anh.filter((a) => !a.DaChon);
check('sample selection 5/15 of 24 photos', r.d.daChon === 5 && r.d.phien.SoAnhDuocChon === 15 && r.d.anh.length === 24, { daChon: r.d.daChon });
r = await call('POST', `/chon-anh/phien/${P}/chon`, { idAnh: anh3 }, tKH); check('photo from another order rejected', r.s === 404, r);
for (let i = 0; i < 10; i++) r = await call('POST', `/chon-anh/phien/${P}/chon`, { idAnh: chua[i].IDAnh }, tKH);
check('choose up to quota', r.s === 200 && r.d.daChon === 15, r.d);
r = await call('POST', `/chon-anh/phien/${P}/chon`, { idAnh: chua[10].IDAnh }, tKH); check('over quota rejected', r.s === 409 && r.d.hetHanMuc, r);
r = await call('POST', `/chon-anh/phien/${P}/chon`, { idAnh: chua[0].IDAnh, ghiChu: 'Cắt ngang vai' }, tKH); check('update note on chosen photo', r.s === 200 && r.d.daChon === 15, r);
r = await call('DELETE', `/chon-anh/phien/${P}/chon/${chua[0].IDAnh}`, null, tKH); check('unselect', r.d.daChon === 14, r.d);
r = await call('POST', `/chon-anh/phien/${P}/chot`, {}, tKH); check('lock list → post-production', r.s === 200 && r.d.sangHauKy === true, r.d);
r = await call('GET', `/don-hang/${ky.IDDonHang}`, null, tKH);
check('order DangHauKy, album created with deadline', r.d.TrangThai === 'DangHauKy' && r.d.album.length === 1 && r.d.album[0].Deadline && r.d.album[0].SoTrangCamKet === 10, r.d.album);
r = await call('POST', `/chon-anh/phien/${P}/chon`, { idAnh: chua[12].IDAnh }, tKH); check('locked list cannot change', r.s === 409, r);

// Mở lại
r = await call('POST', `/chon-anh/phien/${P}/mo-lai`, { lyDo: 'x' }, tSale); check('sale cannot reopen', r.s === 403, r);
r = await call('POST', `/chon-anh/phien/${P}/mo-lai`, {}, tQL); check('reopen requires reason', r.s === 400, r);
r = await call('GET', '/chon-anh/phien', null, tQL); check('manager list shows reopenable', r.d.find((p) => p.IDPhienChon === P)?.coTheMoLai === true, r.d);
r = await call('POST', `/chon-anh/phien/${P}/mo-lai`, { lyDo: 'Khách muốn đổi 2 ảnh' }, tQL); check('reopen', r.s === 200, r);
r = await call('GET', `/don-hang/${ky.IDDonHang}`, null, tKH); check('order back to Đã chụp', r.d.TrangThai === 'DaChup' && r.d.phienChonAnh[0].TrangThai === 'MoLai', r.d.TrangThai);
r = await call('POST', `/chon-anh/phien/${P}/chon`, { idAnh: chua[12].IDAnh }, tKH); check('can choose again after reopen', r.s === 200, r);
r = await call('POST', `/chon-anh/phien/${P}/chot`, {}, tKH); check('lock again → Đang hậu kỳ', r.d.sangHauKy === true, r.d);
r = await call('GET', '/thong-bao', null, tKH); check('customer got reopen notification', r.d.ds.some((t) => /mở lại/.test(t.TieuDe)), r.d.ds.slice(0, 3));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
