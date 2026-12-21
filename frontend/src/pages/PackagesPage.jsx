// Giao diện IV.3.3 Gói và dịch vụ phụ trợ (XL24 – Quản lý studio)
import { useEffect, useState } from 'react';
import { api, formatTien } from '../api.js';
import { Msg, TEN_LOAI_GOI } from '../components/common.jsx';

const GOI_RONG = { TenGoi: '', LoaiGoi: 'Cuoi', MoTa: '', GiaTien: '', ThoiLuongPhut: 120, SoBuoiChup: 1, SoAnhChinhSua: 20, SoTrangAlbum: 10, SoLanSuaToiDa: 2, SoNgayHauKy: 7, PhanTramCoc: 30 };
const PT_RONG = { TenDichVu: '', LoaiPhuTro: 'Khac', DonGia: '', DonViTinh: '' };
const LOAI_PT = { TrangPhuc: 'Trang phục', TrangDiem: 'Trang điểm', AnhThem: 'Ảnh thêm', TrangThem: 'Trang album thêm', LanSuaThem: 'Lần sửa thêm', InThem: 'In thêm', Khac: 'Khác' };
const TRUONG_SO = [
  ['GiaTien', 'Giá (₫)'], ['ThoiLuongPhut', 'Thời lượng/buổi (phút)'], ['SoBuoiChup', 'Số buổi chụp'], ['SoAnhChinhSua', 'Số ảnh chỉnh sửa'],
  ['SoTrangAlbum', 'Số trang album'], ['SoLanSuaToiDa', 'Số lần sửa miễn phí'], ['SoNgayHauKy', 'Số ngày hậu kỳ'], ['PhanTramCoc', 'Tỷ lệ cọc (%)'],
];

export default function PackagesPage() {
  const [data, setData] = useState({ goi: [], phuTro: [] });
  const [goi, setGoi] = useState(null);
  const [pt, setPt] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = () => api('/goi/quan-ly').then(setData).catch((e) => setMsg({ text: e.message }));
  useEffect(() => { load(); }, []);
  const run = async (fn) => {
    setMsg(null);
    try { const r = await fn(); setMsg({ type: 'success', text: r.message }); load(); return true; } catch (e) { setMsg({ text: e.message }); return false; }
  };
  const luuGoi = async (e) => {
    e.preventDefault();
    if (await run(() => api(goi.IDGoi ? `/goi/${goi.IDGoi}` : '/goi', { method: goi.IDGoi ? 'PUT' : 'POST', body: goi }))) setGoi(null);
  };
  const luuPt = async (e) => {
    e.preventDefault();
    if (await run(() => api(pt.IDDichVuPT ? `/goi/phu-tro/${pt.IDDichVuPT}` : '/goi/phu-tro', { method: pt.IDDichVuPT ? 'PUT' : 'POST', body: pt }))) setPt(null);
  };

  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Gói & dịch vụ phụ trợ</h1><p className="muted">Đổi giá không ảnh hưởng các đơn đã đặt. Gói đã có đơn chỉ được ẩn, không được xóa.</p></div>
        <button className="btn" onClick={() => { setGoi({ ...GOI_RONG }); setPt(null); }}>+ Thêm gói</button>
      </div>
      <Msg msg={msg} />
      {goi && (
        <form className="card form" onSubmit={luuGoi}>
          <h3>{goi.IDGoi ? `Sửa gói: ${goi.TenGoi}` : 'Thêm gói chụp'}</h3>
          <div className="grid-2">
            <label>Tên gói<input required value={goi.TenGoi} onChange={(e) => setGoi({ ...goi, TenGoi: e.target.value })} /></label>
            <label>Loại gói
              <select value={goi.LoaiGoi} onChange={(e) => setGoi({ ...goi, LoaiGoi: e.target.value })}>
                {Object.entries(TEN_LOAI_GOI).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          <label>Mô tả<textarea rows={2} value={goi.MoTa || ''} onChange={(e) => setGoi({ ...goi, MoTa: e.target.value })} /></label>
          <div className="grid-4">
            {TRUONG_SO.map(([k, nhan]) => (
              <label key={k}>{nhan}<input type="number" required min={k === 'SoBuoiChup' || k === 'ThoiLuongPhut' ? 1 : 0} max={k === 'PhanTramCoc' ? 100 : undefined}
                value={goi[k]} onChange={(e) => setGoi({ ...goi, [k]: e.target.value })} /></label>
            ))}
          </div>
          <div className="row-actions"><button className="btn">Lưu</button><button type="button" className="btn-ghost" onClick={() => setGoi(null)}>Hủy</button></div>
        </form>
      )}
      <div className="card">
        <div className="table-wrap">
          <table className="table-nowrap">
            <thead><tr><th>Gói</th><th>Loại</th><th className="right">Giá</th><th>Buổi × thời lượng</th><th>Ảnh / trang / lần sửa</th><th>Hậu kỳ</th><th>Cọc</th><th>Đơn</th><th>Trạng thái</th><th /></tr></thead>
            <tbody>
              {data.goi.map((g) => (
                <tr key={g.IDGoi} className={g.TrangThai === 'An' ? 'row-disabled' : ''}>
                  <td><b>{g.TenGoi}</b></td><td>{TEN_LOAI_GOI[g.LoaiGoi]}</td><td className="right">{formatTien(g.GiaTien)}</td>
                  <td>{g.SoBuoiChup} × {g.ThoiLuongPhut}′</td><td>{g.SoAnhChinhSua} / {g.SoTrangAlbum} / {g.SoLanSuaToiDa}</td>
                  <td>{g.SoNgayHauKy} ngày</td><td>{g.PhanTramCoc}%</td><td>{g.SoDon}</td>
                  <td><span className={`status ${g.TrangThai === 'HoatDong' ? 'ok' : 'off'}`}>{g.TrangThai === 'HoatDong' ? 'Đang bán' : 'Đã ẩn'}</span></td>
                  <td className="right">
                    <button className="btn-ghost small" onClick={() => { setGoi({ ...g }); setPt(null); window.scrollTo(0, 0); }}>Sửa</button>{' '}
                    <button className="btn-ghost small" onClick={() => run(() => api(`/goi/${g.IDGoi}/trang-thai`, { method: 'PATCH', body: { trangThai: g.TrangThai === 'HoatDong' ? 'An' : 'HoatDong' } }))}>
                      {g.TrangThai === 'HoatDong' ? 'Ẩn' : 'Mở bán'}</button>{' '}
                    {g.SoDon === 0 && <button className="btn-ghost small danger" onClick={() => window.confirm(`Xóa gói ${g.TenGoi}?`) && run(() => api(`/goi/${g.IDGoi}`, { method: 'DELETE' }))}>Xóa</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="page-head mt">
        <h2>Dịch vụ phụ trợ</h2>
        <button className="btn-ghost" onClick={() => { setPt({ ...PT_RONG }); setGoi(null); }}>+ Thêm dịch vụ</button>
      </div>
      {pt && (
        <form className="card form" onSubmit={luuPt}>
          <div className="grid-4">
            <label>Tên dịch vụ<input required value={pt.TenDichVu} onChange={(e) => setPt({ ...pt, TenDichVu: e.target.value })} /></label>
            <label>Loại<select value={pt.LoaiPhuTro} onChange={(e) => setPt({ ...pt, LoaiPhuTro: e.target.value })}>
              {Object.entries(LOAI_PT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
            <label>Đơn giá (₫)<input type="number" min="0" required value={pt.DonGia} onChange={(e) => setPt({ ...pt, DonGia: e.target.value })} /></label>
            <label>Đơn vị tính<input required value={pt.DonViTinh} onChange={(e) => setPt({ ...pt, DonViTinh: e.target.value })} /></label>
          </div>
          <p className="hint">Loại "Ảnh thêm", "Trang album thêm", "Lần sửa thêm" làm tăng giới hạn tương ứng của đơn.</p>
          <div className="row-actions"><button className="btn">Lưu</button><button type="button" className="btn-ghost" onClick={() => setPt(null)}>Hủy</button></div>
        </form>
      )}
      <div className="card">
        <table className="table-nowrap">
          <thead><tr><th>Dịch vụ</th><th>Loại</th><th className="right">Đơn giá</th><th>Đơn vị</th><th>Đã bán</th><th>Trạng thái</th><th /></tr></thead>
          <tbody>
            {data.phuTro.map((d) => (
              <tr key={d.IDDichVuPT} className={d.TrangThai === 'An' ? 'row-disabled' : ''}>
                <td><b>{d.TenDichVu}</b></td><td>{LOAI_PT[d.LoaiPhuTro]}</td><td className="right">{formatTien(d.DonGia)}</td><td>{d.DonViTinh}</td><td>{d.SoDon}</td>
                <td><span className={`status ${d.TrangThai === 'HoatDong' ? 'ok' : 'off'}`}>{d.TrangThai === 'HoatDong' ? 'Đang bán' : 'Đã ẩn'}</span></td>
                <td className="right">
                  <button className="btn-ghost small" onClick={() => { setPt({ ...d }); setGoi(null); }}>Sửa</button>{' '}
                  <button className="btn-ghost small" onClick={() => run(() => api(`/goi/phu-tro/${d.IDDichVuPT}/trang-thai`, { method: 'PATCH', body: { trangThai: d.TrangThai === 'HoatDong' ? 'An' : 'HoatDong' } }))}>
                    {d.TrangThai === 'HoatDong' ? 'Ẩn' : 'Mở bán'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
