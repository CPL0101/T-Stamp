// Giao diện IV.2.1 Quản lý khách hàng (Sale / Quản lý studio)
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatTien } from '../api.js';
import { Msg, StatusBadge, fmtNgayGio } from '../components/common.jsx';

const NGUON = { Website: 'Website', Facebook: 'Facebook', Zalo: 'Zalo', DienThoai: 'Điện thoại', TrucTiep: 'Trực tiếp' };
const formRong = { hoTen: '', soDienThoai: '', email: '', nguonKhach: 'DienThoai', ghiChu: '', dongYLuuThongTin: false };

export default function CustomersPage() {
  const [q, setQ] = useState('');
  const [ds, setDs] = useState([]);
  const [chon, setChon] = useState(null);
  const [form, setForm] = useState(null);
  const [ghiChu, setGhiChu] = useState('');
  const [msg, setMsg] = useState(null);

  const load = () => api(`/khach-hang?q=${encodeURIComponent(q)}`).then(setDs).catch((e) => setMsg({ text: e.message }));
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [q]); // eslint-disable-line
  const xem = async (id) => { const k = await api(`/khach-hang/${id}`); setChon(k); setGhiChu(k.GhiChu || ''); setForm(null); };

  const tao = async (e) => {
    e.preventDefault(); setMsg(null);
    try {
      const r = await api('/khach-hang', { method: 'POST', body: form });
      setMsg({ type: 'success', text: r.message }); setForm(null); await load(); xem(r.idKhachHang);
    } catch (e2) {
      setMsg({ text: e2.message });
      if (e2.data?.idKhachHang) xem(e2.data.idKhachHang);
    }
  };
  const luuGhiChu = async () => {
    try { setMsg({ type: 'success', text: (await api(`/khach-hang/${chon.IDKhachHang}`, { method: 'PATCH', body: { ghiChu } })).message }); xem(chon.IDKhachHang); }
    catch (e) { setMsg({ text: e.message }); }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Khách hàng</h1>
          <p className="muted">Tra cứu khách theo số điện thoại, tạo hồ sơ cho khách đặt qua điện thoại / Facebook, ghi chú nhu cầu.</p>
        </div>
        <button className="btn" onClick={() => { setForm({ ...formRong, soDienThoai: /^\d+$/.test(q) ? q : '' }); setChon(null); }}>+ Tạo hồ sơ khách</button>
      </div>
      <Msg msg={msg} />
      <div className="split">
        <div className="card">
          <input className="search full" placeholder="Tìm theo tên, số điện thoại, email…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
          <div className="list">
            {ds.map((k) => (
              <button key={k.IDKhachHang} className={`list-item ${chon?.IDKhachHang === k.IDKhachHang ? 'active' : ''}`} onClick={() => xem(k.IDKhachHang)}>
                <div><b>{k.HoTen}</b> {!k.CoTaiKhoan && <span className="tag">Chưa có TK</span>}</div>
                <small className="muted">{k.SoDienThoai} · {k.SoDon} đơn · {NGUON[k.NguonKhach] || '—'}</small>
              </button>
            ))}
            {!ds.length && <p className="muted">Không tìm thấy khách hàng.</p>}
          </div>
        </div>

        <div>
          {form && (
            <form className="card form" onSubmit={tao}>
              <h3>Tạo hồ sơ khách hàng</h3>
              <div className="grid-2">
                <label>Họ tên<input required value={form.hoTen} onChange={(e) => setForm({ ...form, hoTen: e.target.value })} /></label>
                <label>Số điện thoại<input required pattern="0[0-9]{9}" value={form.soDienThoai} onChange={(e) => setForm({ ...form, soDienThoai: e.target.value })} /></label>
                <label>Email<input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
                <label>Nguồn khách
                  <select value={form.nguonKhach} onChange={(e) => setForm({ ...form, nguonKhach: e.target.value })}>
                    {Object.entries(NGUON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </label>
              </div>
              <label>Nhu cầu / ghi chú<textarea rows={3} value={form.ghiChu} onChange={(e) => setForm({ ...form, ghiChu: e.target.value })} /></label>
              <label className="check"><input type="checkbox" checked={form.dongYLuuThongTin} onChange={(e) => setForm({ ...form, dongYLuuThongTin: e.target.checked })} />
                <span>Khách đã đồng ý cho studio lưu thông tin cá nhân (Luật Bảo vệ dữ liệu cá nhân số 91/2025/QH15)</span></label>
              <div className="row-actions"><button className="btn">Tạo hồ sơ</button><button type="button" className="btn-ghost" onClick={() => setForm(null)}>Hủy</button></div>
            </form>
          )}
          {chon && (
            <div className="card">
              <div className="page-head">
                <div>
                  <h2>{chon.HoTen}</h2>
                  <p className="muted">{chon.SoDienThoai}{chon.Email && ` · ${chon.Email}`} · {NGUON[chon.NguonKhach] || '—'} · {chon.DiemTichLuy} điểm</p>
                  <p className="muted">{chon.CoTaiKhoan ? 'Đã có tài khoản website' : 'Chưa có tài khoản (hồ sơ do Sale tạo)'} · Đồng ý lưu thông tin: {fmtNgayGio(chon.NgayDongY)}</p>
                </div>
                <Link className="btn" to={`/quan-tri/don-hang/tao?khach=${chon.IDKhachHang}`}>+ Tạo đơn</Link>
              </div>
              <label className="stack">Ghi chú nhu cầu, kết quả chăm sóc
                <textarea rows={3} value={ghiChu} onChange={(e) => setGhiChu(e.target.value)} />
              </label>
              <button className="btn-ghost small" onClick={luuGhiChu}>Lưu ghi chú</button>
              <h3 className="mt">Lịch sử đơn hàng</h3>
              {!chon.donHang.length ? <p className="muted">Chưa có đơn.</p> : (
                <table className="table-nowrap">
                  <thead><tr><th>Mã đơn</th><th>Gói</th><th>Trạng thái</th><th className="right">Tổng</th></tr></thead>
                  <tbody>
                    {chon.donHang.map((d) => (
                      <tr key={d.IDDonHang}>
                        <td><Link to={`/quan-tri/don-hang/${d.IDDonHang}`}>{d.MaDonHang}</Link></td>
                        <td>{d.TenGoi}</td><td><StatusBadge trangThai={d.TrangThai} /></td><td className="right">{formatTien(d.TongGiaTri)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
          {!form && !chon && <div className="empty-state small">Chọn một khách hàng để xem hồ sơ và lịch sử đơn.</div>}
        </div>
      </div>
    </div>
  );
}
